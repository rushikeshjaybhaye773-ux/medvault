import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import {
  canAccessSubject,
  canDownloadContent,
  canUploadMediaType,
  canViewContent,
  getEffectivePermissions,
  isAdminRole,
} from '../middleware/rbac.js';
import { Bookmark } from '../models/Bookmark.js';
import { Content, MediaType } from '../models/Content.js';
import { DownloadHistory } from '../models/DownloadHistory.js';
import { StorageReservation } from '../models/StorageReservation.js';
import { Subject } from '../models/Subject.js';
import { UploadSession } from '../models/UploadSession.js';
import { User } from '../models/User.js';
import { WatchProgress } from '../models/WatchProgress.js';
import { createNotification } from '../services/notificationService.js';
import {
  checkAndReserveQuota,
  getPlatformStorageStats,
  getSystemSettings,
} from '../services/quotaService.js';
import { generateObjectKey, storageService } from '../services/storageService.js';
import { getClientIp, recordAudit } from '../utils/audit.js';
import { validateUploadFile } from '../utils/fileValidation.js';

const initiateUploadSchema = z.object({
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  fileSizeBytes: z.number().positive(),
  mediaType: z.enum(['video', 'image', 'pdf', 'document', 'presentation']),
  subjectId: z.string(),
  isMultipart: z.boolean().optional().default(false),
  partCount: z.number().int().min(1).max(5000).optional().default(1),
  checksum: z.string().optional(),
});

const completeUploadSchema = z.object({
  uploadSessionId: z.string(),
  parts: z
    .array(z.object({ partNumber: z.number().int().min(1), etag: z.string().min(1) }))
    .optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().default(''),
  subjectId: z.string(),
  topicId: z.string().nullable().optional(),
  chapterId: z.string().nullable().optional(),
  folderId: z.string().nullable().optional(),
  tags: z.array(z.string()).optional().default([]),
  visibility: z.enum(['private', 'shared_all', 'selected']).optional().default('shared_all'),
  allowedUsers: z.array(z.string()).optional().default([]),
  allowedGroups: z.array(z.string()).optional().default([]),
  durationSeconds: z.number().nullable().optional(),
  checksum: z.string().optional(),
  deidentifiedConfirmed: z.boolean().optional().default(false),
});

export async function initiateUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const parsed = initiateUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid upload request' });
    return;
  }

  const { fileName, mimeType, fileSizeBytes, mediaType, subjectId, isMultipart, partCount, checksum } =
    parsed.data;

  const perms = await getEffectivePermissions(user);
  if (!canUploadMediaType(perms, mediaType)) {
    res.status(403).json({ error: `You do not have permission to upload ${mediaType} files.` });
    return;
  }

  const subject = await Subject.findById(subjectId);
  if (!subject || !(await canAccessSubject(user, subject))) {
    res.status(403).json({ error: 'You do not have access to the selected subject.' });
    return;
  }

  const settings = await getSystemSettings();
  const validation = validateUploadFile(
    fileName,
    mimeType,
    mediaType,
    fileSizeBytes,
    settings.maxFileSizeBytes
  );
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  // Duplicate detection if checksum provided
  let duplicateWarning: string | null = null;
  if (checksum) {
    const existing = await Content.findOne({ checksum, subjectId }).select('title');
    if (existing) {
      duplicateWarning = `A similar file ("${existing.title}") already exists in this subject.`;
    }
  }

  const objectKey = generateObjectKey(user._id.toString(), mediaType, validation.extension);
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  const session = await UploadSession.create({
    userId: user._id,
    objectKey,
    isMultipart: isMultipart || fileSizeBytes > 50 * 1024 * 1024,
    fileName,
    mimeType,
    fileSizeBytes,
    mediaType,
    status: 'initiated',
    expiresAt,
  });

  const quotaResult = await checkAndReserveQuota(
    user._id as mongoose.Types.ObjectId,
    session._id as mongoose.Types.ObjectId,
    fileSizeBytes
  );
  if (!quotaResult.allowed) {
    await session.deleteOne();
    res.status(403).json({ error: quotaResult.reason });
    return;
  }

  if (session.isMultipart) {
    const { uploadId } = await storageService.initiateMultipartUpload(objectKey, mimeType);
    session.uploadId = uploadId;
    session.status = 'uploading';
    await session.save();

    const partUrls = [];
    const count = Math.max(1, partCount);
    for (let i = 1; i <= count; i++) {
      const url = await storageService.getSignedUploadPartUrl(objectKey, uploadId, i);
      partUrls.push({ partNumber: i, url });
    }

    res.status(201).json({
      uploadSessionId: session._id,
      isMultipart: true,
      uploadId,
      objectKey,
      partUrls,
      duplicateWarning,
      isCompatiblePlayback: validation.isCompatiblePlayback,
      conversionNote: validation.conversionNote,
      driver: storageService.getDriver(),
    });
    return;
  }

  const uploadUrl = await storageService.getSignedPutUrl(objectKey, mimeType);
  session.status = 'uploading';
  await session.save();

  res.status(201).json({
    uploadSessionId: session._id,
    isMultipart: false,
    objectKey,
    uploadUrl,
    duplicateWarning,
    isCompatiblePlayback: validation.isCompatiblePlayback,
    conversionNote: validation.conversionNote,
    driver: storageService.getDriver(),
  });
}

export async function getPartUploadUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
  const session = await UploadSession.findOne({
    _id: req.params.sessionId,
    userId: req.user!._id,
  });
  if (!session || !session.isMultipart || !session.uploadId) {
    res.status(404).json({ error: 'Multipart upload session not found.' });
    return;
  }
  const partNumber = parseInt(String(req.params.partNumber), 10);
  if (isNaN(partNumber) || partNumber < 1) {
    res.status(400).json({ error: 'Invalid part number.' });
    return;
  }
  const url = await storageService.getSignedUploadPartUrl(
    session.objectKey,
    session.uploadId,
    partNumber
  );
  res.json({ partNumber, url });
}

export async function completeUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const parsed = completeUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid completion data' });
    return;
  }

  const data = parsed.data;
  const session = await UploadSession.findOne({
    _id: data.uploadSessionId,
    userId: user._id,
  });

  if (!session || session.status === 'completed' || session.status === 'aborted') {
    res.status(404).json({ error: 'Active upload session not found.' });
    return;
  }

  if (session.isMultipart && session.uploadId) {
    if (!data.parts || data.parts.length === 0) {
      res.status(400).json({ error: 'Parts list is required to complete multipart upload.' });
      return;
    }
    await storageService.completeMultipartUpload(session.objectKey, session.uploadId, data.parts);
  }

  // Verify actual object exists in R2 / local storage
  const head = await storageService.headObject(session.objectKey);
  if (!head.exists || head.sizeBytes <= 0) {
    await StorageReservation.updateMany(
      { uploadSessionId: session._id, status: 'active' },
      { status: 'released' }
    );
    session.status = 'aborted';
    await session.save();
    res.status(400).json({ error: 'Uploaded object could not be verified in storage.' });
    return;
  }

  const settings = await getSystemSettings();
  const validation = validateUploadFile(
    session.fileName,
    session.mimeType,
    session.mediaType,
    head.sizeBytes,
    settings.maxFileSizeBytes
  );

  const perms = await getEffectivePermissions(user);
  const visibility =
    isAdminRole(user) || perms.canShareContent ? data.visibility : 'private';

  const requiresApproval = !isAdminRole(user) && settings.requireUploadApproval;
  const status = requiresApproval ? 'pending_approval' : 'published';

  const content = await Content.create({
    title: data.title,
    description: data.description,
    mediaType: session.mediaType,
    mimeType: session.mimeType,
    originalFileName: session.fileName,
    extension: validation.extension,
    fileSizeBytes: head.sizeBytes,
    objectKey: session.objectKey,
    durationSeconds: data.durationSeconds || null,
    tags: data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    subjectId: data.subjectId,
    topicId: data.topicId || null,
    chapterId: data.chapterId || null,
    folderId: data.folderId || null,
    uploadedBy: user._id,
    uploaderUsername: user.username,
    visibility,
    allowedUsers: data.allowedUsers,
    allowedGroups: data.allowedGroups,
    status,
    checksum: data.checksum || null,
    isCompatiblePlayback: validation.isCompatiblePlayback,
    conversionNote: validation.conversionNote,
    deidentifiedConfirmed: data.deidentifiedConfirmed,
  });

  session.status = 'completed';
  await session.save();

  await StorageReservation.updateMany(
    { uploadSessionId: session._id, status: 'active' },
    { status: 'committed' }
  );

  await User.findByIdAndUpdate(user._id, {
    $inc: { usedStorageBytes: head.sizeBytes },
  });

  await createNotification({
    userId: user._id as mongoose.Types.ObjectId,
    type: 'upload_completed',
    title: 'Upload Completed',
    message: requiresApproval
      ? `"${content.title}" was uploaded and is pending administrator approval.`
      : `"${content.title}" has been published successfully.`,
    link: `/materials/${content._id}`,
  });

  // Check storage warnings for admins
  const stats = await getPlatformStorageStats();
  if (stats.usagePercent >= 75) {
    const admins = await User.find({ role: { $in: ['super_admin', 'admin'] }, status: 'active' });
    for (const admin of admins) {
      await createNotification({
        userId: admin._id as mongoose.Types.ObjectId,
        type: 'storage_warning',
        title: `Storage at ${stats.usagePercent}%`,
        message: `Platform storage usage has reached ${stats.usagePercent}% of the configured quota.`,
        link: '/admin/storage',
      });
    }
  }

  await recordAudit({
    actorId: user._id,
    actorUsername: user.username,
    action: 'CONTENT_UPLOADED',
    targetType: 'content',
    targetId: content._id.toString(),
    details: { title: content.title, sizeBytes: head.sizeBytes, mediaType: content.mediaType },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ content });
}

export async function abortUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const session = await UploadSession.findOne({
    _id: req.params.sessionId,
    userId: req.user!._id,
  });
  if (!session) {
    res.status(404).json({ error: 'Upload session not found.' });
    return;
  }

  if (session.isMultipart && session.uploadId) {
    await storageService.abortMultipartUpload(session.objectKey, session.uploadId);
  }
  session.status = 'aborted';
  await session.save();

  await StorageReservation.updateMany(
    { uploadSessionId: session._id, status: 'active' },
    { status: 'released' }
  );

  res.json({ ok: true });
}

export async function listContent(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const {
    q,
    mediaType,
    subjectId,
    topicId,
    chapterId,
    folderId,
    myUploads,
    shared,
    sort = 'recent',
    dateFrom,
    dateTo,
    page = '1',
    limit = '24',
  } = req.query as Record<string, string>;

  const filter: Record<string, unknown> = {};
  if (mediaType && mediaType !== 'all') {
    if (mediaType === 'documents') {
      filter.mediaType = { $in: ['pdf', 'document', 'presentation'] };
    } else {
      filter.mediaType = mediaType;
    }
  }
  if (subjectId) filter.subjectId = subjectId;
  if (topicId) filter.topicId = topicId;
  if (chapterId) filter.chapterId = chapterId;
  if (folderId) filter.folderId = folderId === 'null' ? null : folderId;

  if (myUploads === 'true') {
    filter.uploadedBy = user._id;
  } else if (shared === 'true') {
    filter.uploadedBy = { $ne: user._id };
    filter.visibility = { $in: ['shared_all', 'selected'] };
    filter.status = 'published';
  } else if (!isAdminRole(user)) {
    filter.$or = [{ uploadedBy: user._id }, { status: 'published' }];
  }

  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) (filter.createdAt as any).$gte = new Date(dateFrom);
    if (dateTo) (filter.createdAt as any).$lte = new Date(dateTo);
  }

  if (q && q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [
      {
        $or: [
          { title: regex },
          { description: regex },
          { tags: regex },
          { uploaderUsername: regex },
          { originalFileName: regex },
        ],
      },
    ];
  }

  let sortObj: Record<string, 1 | -1> = { createdAt: -1 };
  if (sort === 'most_viewed') sortObj = { viewCount: -1, createdAt: -1 };
  else if (sort === 'most_downloaded') sortObj = { downloadRequestCount: -1, createdAt: -1 };
  else if (sort === 'title') sortObj = { title: 1 };

  const candidates = await Content.find(filter)
    .populate('subjectId', 'name slug color')
    .populate('folderId', 'name')
    .sort(sortObj)
    .limit(500);

  const authorized = [];
  for (const item of candidates) {
    if (await canViewContent(user, item)) {
      authorized.push(item);
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 24));
  const total = authorized.length;
  const items = authorized.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.json({
    items,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum),
  });
}

export async function getContentById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id)
    .populate('subjectId', 'name slug color')
    .populate('topicId', 'name')
    .populate('chapterId', 'name')
    .populate('folderId', 'name');

  if (!content) {
    res.status(404).json({ error: 'Study material not found.' });
    return;
  }

  if (!(await canViewContent(user, content))) {
    res.status(403).json({ error: 'You are not authorized to access this study material.' });
    return;
  }

  const [canDownload, perms, bookmark, watchProgress] = await Promise.all([
    canDownloadContent(user, content),
    getEffectivePermissions(user),
    Bookmark.findOne({ userId: user._id, contentId: content._id }),
    WatchProgress.findOne({ userId: user._id, contentId: content._id }),
  ]);

  const isOwner = content.uploadedBy.toString() === user._id.toString();
  const canEdit = isAdminRole(user) || (isOwner && perms.canEditOwnUploads);
  const canDelete = isAdminRole(user) || (isOwner && perms.canDeleteOwnUploads);

  res.json({
    content,
    capabilities: {
      canDownload,
      canEdit,
      canDelete,
      isBookmarked: Boolean(bookmark),
    },
    watchProgress,
  });
}

export async function getPlaybackUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }

  if (!(await canViewContent(user, content))) {
    res.status(403).json({ error: 'Unauthorized to view this media.' });
    return;
  }

  const settings = await getSystemSettings();
  const expiry = settings.signedUrlExpirySeconds || env.SIGNED_URL_EXPIRY_SECONDS;
  const url = await storageService.getSignedPlaybackUrl(content.objectKey, content.mimeType, expiry);

  if (req.query.renew !== 'true') {
    await Content.findByIdAndUpdate(content._id, { $inc: { viewCount: 1 } });
  }

  res.json({
    url,
    expiresInSeconds: expiry,
    watermark: settings.enableVideoWatermark ? user.username : null,
    isCompatiblePlayback: content.isCompatiblePlayback,
    conversionNote: content.conversionNote,
  });
}

export async function getDownloadUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }

  if (!(await canDownloadContent(user, content))) {
    await recordAudit({
      actorId: user._id,
      actorUsername: user.username,
      action: 'DOWNLOAD_DENIED',
      targetType: 'content',
      targetId: content._id.toString(),
      ipAddress: getClientIp(req),
      status: 'denied',
    });
    res.status(403).json({ error: 'You do not have permission to download this file.' });
    return;
  }

  const settings = await getSystemSettings();
  const expiry = settings.signedUrlExpirySeconds || env.SIGNED_URL_EXPIRY_SECONDS;
  const url = await storageService.getSignedDownloadUrl(
    content.objectKey,
    content.originalFileName,
    expiry
  );

  const history = await DownloadHistory.create({
    userId: user._id,
    contentId: content._id,
    contentTitle: content.title,
    mediaType: content.mediaType,
    fileSizeBytes: content.fileSizeBytes,
    status: 'authorized_requested',
    ipAddress: getClientIp(req),
    userAgent: req.headers['user-agent'] || 'unknown',
  });

  await Content.findByIdAndUpdate(content._id, { $inc: { downloadRequestCount: 1 } });

  await recordAudit({
    actorId: user._id,
    actorUsername: user.username,
    action: 'DOWNLOAD_AUTHORIZED',
    targetType: 'content',
    targetId: content._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.json({
    url,
    fileName: content.originalFileName,
    expiresInSeconds: expiry,
    downloadHistoryId: history._id,
  });
}

export async function confirmDownload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const history = await DownloadHistory.findOne({
    _id: req.params.historyId,
    userId: req.user!._id,
  });
  if (!history) {
    res.status(404).json({ error: 'Download record not found.' });
    return;
  }
  if (history.status !== 'confirmed_completed') {
    history.status = 'confirmed_completed';
    await history.save();
    await Content.findByIdAndUpdate(history.contentId, { $inc: { downloadConfirmedCount: 1 } });
  }
  res.json({ ok: true });
}

export async function updateContent(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }

  const isOwner = content.uploadedBy.toString() === user._id.toString();
  const perms = await getEffectivePermissions(user);
  if (!isAdminRole(user) && !(isOwner && perms.canEditOwnUploads)) {
    res.status(403).json({ error: 'You are not authorized to edit this material.' });
    return;
  }

  const { title, description, tags, visibility, allowedUsers, allowedGroups, folderId } = req.body;
  if (title) content.title = title;
  if (description !== undefined) content.description = description;
  if (Array.isArray(tags)) content.tags = tags;
  if (visibility && (isAdminRole(user) || perms.canShareContent)) {
    content.visibility = visibility;
  }
  if (Array.isArray(allowedUsers)) content.allowedUsers = allowedUsers;
  if (Array.isArray(allowedGroups)) content.allowedGroups = allowedGroups;
  if (folderId !== undefined) content.folderId = folderId || null;

  await content.save();
  res.json({ content });
}

export async function deleteContent(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }

  const isOwner = content.uploadedBy.toString() === user._id.toString();
  const perms = await getEffectivePermissions(user);
  const settings = await getSystemSettings();

  if (
    !isAdminRole(user) &&
    !(isOwner && perms.canDeleteOwnUploads && settings.allowStudentDeleteOwn)
  ) {
    res.status(403).json({ error: 'You are not authorized to delete this material.' });
    return;
  }

  await storageService.deleteObject(content.objectKey);
  await User.findByIdAndUpdate(content.uploadedBy, {
    $inc: { usedStorageBytes: -content.fileSizeBytes },
  });
  await Promise.all([
    Bookmark.deleteMany({ contentId: content._id }),
    WatchProgress.deleteMany({ contentId: content._id }),
    content.deleteOne(),
  ]);

  await recordAudit({
    actorId: user._id,
    actorUsername: user.username,
    action: 'CONTENT_DELETED',
    targetType: 'content',
    targetId: String(req.params.id),
    details: { title: content.title },
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
}

export async function toggleBookmark(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const content = await Content.findById(req.params.id);
  if (!content || !(await canViewContent(user, content))) {
    res.status(404).json({ error: 'Study material not found.' });
    return;
  }

  const existing = await Bookmark.findOne({ userId: user._id, contentId: content._id });
  if (existing) {
    await existing.deleteOne();
    res.json({ bookmarked: false });
  } else {
    await Bookmark.create({ userId: user._id, contentId: content._id });
    res.json({ bookmarked: true });
  }
}

export async function listBookmarks(req: AuthenticatedRequest, res: Response): Promise<void> {
  const bookmarks = await Bookmark.find({ userId: req.user!._id })
    .populate({
      path: 'contentId',
      populate: { path: 'subjectId', select: 'name slug color' },
    })
    .sort({ createdAt: -1 });

  const items = [];
  for (const b of bookmarks) {
    const c = b.contentId as any;
    if (c && (await canViewContent(req.user!, c))) {
      items.push(c);
    }
  }
  res.json({ items });
}

export async function updateWatchProgress(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { positionSeconds = 0, durationSeconds = 0, completed = false } = req.body;
  const progress = await WatchProgress.findOneAndUpdate(
    { userId: req.user!._id, contentId: req.params.id },
    {
      positionSeconds,
      durationSeconds,
      completed: Boolean(completed) || (durationSeconds > 0 && positionSeconds / durationSeconds >= 0.9),
      lastWatchedAt: new Date(),
    },
    { upsert: true, new: true }
  );
  res.json({ progress });
}

export async function getDownloadHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const history = await DownloadHistory.find({ userId: req.user!._id })
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ history });
}

export async function getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const allPublished = await Content.find({
    $or: [{ uploadedBy: user._id }, { status: 'published' }],
  })
    .populate('subjectId', 'name slug color')
    .sort({ createdAt: -1 })
    .limit(200);

  const visible = [];
  for (const c of allPublished) {
    if (await canViewContent(user, c)) visible.push(c);
  }

  const videoCount = visible.filter((c) => c.mediaType === 'video').length;
  const imageCount = visible.filter((c) => c.mediaType === 'image').length;
  const documentCount = visible.filter((c) =>
    ['pdf', 'document', 'presentation'].includes(c.mediaType)
  ).length;

  const [subjectCount, recentDownloads, bookmarks, watchHistory, storageStats] = await Promise.all([
    Subject.countDocuments({ isActive: true }),
    DownloadHistory.find({ userId: user._id }).sort({ createdAt: -1 }).limit(5),
    Bookmark.find({ userId: user._id })
      .populate('contentId', 'title mediaType fileSizeBytes')
      .sort({ createdAt: -1 })
      .limit(5),
    WatchProgress.find({ userId: user._id, completed: false })
      .populate('contentId', 'title mediaType durationSeconds subjectId')
      .sort({ lastWatchedAt: -1 })
      .limit(5),
    getPlatformStorageStats(),
  ]);

  const completedVideos = await WatchProgress.countDocuments({ userId: user._id, completed: true });

  res.json({
    counts: {
      videos: videoCount,
      images: imageCount,
      documents: documentCount,
      subjects: subjectCount,
      completedVideos,
    },
    recentUploads: visible.slice(0, 6),
    continueWatching: watchHistory.filter((w) => w.contentId),
    recentDownloads,
    bookmarks: bookmarks.filter((b) => b.contentId).map((b) => b.contentId),
    storage: storageStats,
  });
}
