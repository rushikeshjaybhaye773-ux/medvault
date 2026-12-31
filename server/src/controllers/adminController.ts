import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { AccessPermission } from '../models/AccessPermission.js';
import { AuditLog } from '../models/AuditLog.js';
import { Content } from '../models/Content.js';
import { DownloadHistory } from '../models/DownloadHistory.js';
import { Session } from '../models/Session.js';
import { StorageReservation } from '../models/StorageReservation.js';
import { UploadSession } from '../models/UploadSession.js';
import {
  defaultDenyPermissions,
  fullPermissions,
  User,
} from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { createNotification } from '../services/notificationService.js';
import {
  expireStaleReservations,
  getPlatformStorageStats,
  getSystemSettings,
} from '../services/quotaService.js';
import { storageService } from '../services/storageService.js';
import { getClientIp, recordAudit } from '../utils/audit.js';
import { generateTemporaryPassword, hashPassword } from '../utils/crypto.js';

const createUserSchema = z.object({
  username: z.string().min(3).max(40),
  email: z.string().email(),
  fullName: z.string().min(2).max(100),
  role: z.enum(['admin', 'student']).default('student'),
  password: z.string().min(8).optional(),
  storageQuotaBytes: z.number().positive().optional(),
  accessExpiresAt: z.string().nullable().optional(),
  permissions: z.record(z.boolean()).optional(),
  assignedSubjects: z.array(z.string()).optional(),
  assignedFolders: z.array(z.string()).optional(),
  groups: z.array(z.string()).optional(),
});

export async function listUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
  const users = await User.find().sort({ createdAt: -1 });
  const [uploadAgg, downloadAgg] = await Promise.all([
    Content.aggregate([{ $group: { _id: '$uploadedBy', count: { $sum: 1 } } }]),
    DownloadHistory.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 } } }]),
  ]);

  const uploadMap = new Map(uploadAgg.map((r) => [r._id.toString(), r.count]));
  const downloadMap = new Map(downloadAgg.map((r) => [r._id.toString(), r.count]));

  res.json({
    users: users.map((u) => ({
      ...u.toObject(),
      uploadedFileCount: uploadMap.get(u._id.toString()) || 0,
      downloadCount: downloadMap.get(u._id.toString()) || 0,
    })),
  });
}

export async function getUserDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = await User.findById(req.params.id)
    .populate('assignedSubjects', 'name')
    .populate('assignedFolders', 'name')
    .populate('groups', 'name');
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const [uploads, downloads, sessions] = await Promise.all([
    Content.find({ uploadedBy: user._id }).sort({ createdAt: -1 }).limit(20),
    DownloadHistory.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20),
    Session.find({ userId: user._id, revokedAt: null, expiresAt: { $gt: new Date() } }).select(
      '-refreshTokenHash'
    ),
  ]);

  res.json({ user, uploads, downloads, sessions });
}

export async function createUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user data' });
    return;
  }

  const data = parsed.data;
  if (data.role === 'admin' && req.user!.role !== 'super_admin') {
    res.status(403).json({ error: 'Only the Super Admin can create Administrator accounts.' });
    return;
  }

  const existing = await User.findOne({
    $or: [{ username: data.username.toLowerCase() }, { email: data.email.toLowerCase() }],
  });
  if (existing) {
    res.status(409).json({ error: 'Username or email already exists.' });
    return;
  }

  const tempPassword = data.password || generateTemporaryPassword();
  const passwordHash = await hashPassword(tempPassword);
  const settings = await getSystemSettings();

  const permissions =
    data.role === 'admin'
      ? { ...fullPermissions }
      : { ...defaultDenyPermissions, ...(data.permissions || {}) };

  const user = await User.create({
    username: data.username.toLowerCase(),
    email: data.email.toLowerCase(),
    fullName: data.fullName,
    passwordHash,
    role: data.role,
    status: 'active',
    permissions,
    assignedSubjects: data.assignedSubjects || [],
    assignedFolders: data.assignedFolders || [],
    groups: data.groups || [],
    accessExpiresAt: data.accessExpiresAt ? new Date(data.accessExpiresAt) : null,
    storageQuotaBytes: data.storageQuotaBytes || settings.defaultUserQuotaBytes,
    mustChangePassword: true,
    createdBy: req.user!._id,
  });

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'USER_CREATED',
    targetType: 'user',
    targetId: user._id.toString(),
    details: { username: user.username, role: user.role },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    user,
    temporaryPassword: tempPassword,
  });
}

export async function updateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  const target = await User.findById(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (target.role === 'super_admin' && req.user!.role !== 'super_admin') {
    res.status(403).json({ error: 'Cannot modify Super Admin.' });
    return;
  }

  const {
    fullName,
    role,
    status,
    permissions,
    assignedSubjects,
    assignedFolders,
    groups,
    accessExpiresAt,
    storageQuotaBytes,
  } = req.body;

  if (fullName) target.fullName = fullName;
  if (role && req.user!.role === 'super_admin' && target.role !== 'super_admin') {
    target.role = role;
  }
  if (status && ['active', 'suspended', 'disabled'].includes(status)) {
    target.status = status;
    if (status !== 'active') {
      await Session.updateMany(
        { userId: target._id, revokedAt: null },
        { revokedAt: new Date(), revokedReason: `account_${status}` }
      );
    }
  }
  if (permissions) {
    target.permissions = { ...target.permissions, ...permissions };
  }
  if (Array.isArray(assignedSubjects)) target.assignedSubjects = assignedSubjects;
  if (Array.isArray(assignedFolders)) target.assignedFolders = assignedFolders;
  if (Array.isArray(groups)) target.groups = groups;
  if (accessExpiresAt !== undefined) {
    target.accessExpiresAt = accessExpiresAt ? new Date(accessExpiresAt) : null;
  }
  if (typeof storageQuotaBytes === 'number' && storageQuotaBytes > 0) {
    target.storageQuotaBytes = storageQuotaBytes;
  }

  await target.save();

  await createNotification({
    userId: target._id as mongoose.Types.ObjectId,
    type: 'access_granted',
    title: 'Account Permissions Updated',
    message: 'An administrator has updated your access permissions or account settings.',
    link: '/profile',
  });

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'USER_UPDATED',
    targetType: 'user',
    targetId: target._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.json({ user: target });
}

export async function resetUserPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const target = await User.findById(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (
    target.role === 'super_admin' &&
    target._id.toString() !== req.user!._id.toString() &&
    req.user!.username !== 'admin'
  ) {
    res.status(403).json({ error: 'Only the primary @admin can reset another Super Admin password.' });
    return;
  }

  const tempPassword = req.body.newPassword || generateTemporaryPassword();
  target.passwordHash = await hashPassword(tempPassword);
  target.mustChangePassword = true;
  target.failedLoginAttempts = 0;
  target.lockUntil = null;
  await target.save();

  await Session.updateMany(
    { userId: target._id, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'admin_password_reset' }
  );

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'USER_PASSWORD_RESET',
    targetType: 'user',
    targetId: target._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.json({ temporaryPassword: tempPassword });
}

export async function revokeUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  await Session.updateMany(
    { userId: req.params.id, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'revoked_by_admin' }
  );
  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'USER_SESSIONS_REVOKED',
    targetType: 'user',
    targetId: String(req.params.id),
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
}

export async function deleteUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  const target = await User.findById(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'super_admin') {
    res.status(403).json({ error: 'Super Admin account cannot be deleted.' });
    return;
  }

  const retainContent = req.body?.retainContent !== false;
  if (retainContent) {
    await Content.updateMany(
      { uploadedBy: target._id },
      { uploadedBy: req.user!._id, uploaderUsername: `${target.username} (retained)` }
    );
  } else {
    const contents = await Content.find({ uploadedBy: target._id });
    for (const c of contents) {
      await storageService.deleteObject(c.objectKey);
      await c.deleteOne();
    }
  }

  await Session.deleteMany({ userId: target._id });
  await target.deleteOne();

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'USER_DELETED',
    targetType: 'user',
    targetId: String(req.params.id),
    details: { retainContent },
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
}

export async function listGroups(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const groups = await UserGroup.find().populate('members', 'username fullName email');
  res.json({ groups });
}

export async function createGroup(req: AuthenticatedRequest, res: Response): Promise<void> {
  const group = await UserGroup.create({
    ...req.body,
    createdBy: req.user!._id,
  });
  res.status(201).json({ group });
}

export async function listAccessPermissions(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const permissions = await AccessPermission.find().sort({ createdAt: -1 }).limit(100);
  res.json({ permissions });
}

export async function grantAccessPermission(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { targetType, targetId, granteeType, granteeId, canView, canDownload, canUpload, expiresAt } =
    req.body;
  const grant = await AccessPermission.findOneAndUpdate(
    { targetType, targetId, granteeType, granteeId },
    {
      canView: Boolean(canView),
      canDownload: Boolean(canDownload),
      canUpload: Boolean(canUpload),
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      grantedBy: req.user!._id,
    },
    { upsert: true, new: true }
  );
  res.status(201).json({ grant });
}

export async function revokeAccessPermission(req: AuthenticatedRequest, res: Response): Promise<void> {
  await AccessPermission.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}

export async function listPendingApprovals(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const items = await Content.find({ status: 'pending_approval' })
    .populate('subjectId', 'name')
    .sort({ createdAt: -1 });
  res.json({ items });
}

export async function approveContent(req: AuthenticatedRequest, res: Response): Promise<void> {
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }
  content.status = 'published';
  content.approvedBy = req.user!._id as mongoose.Types.ObjectId;
  content.approvedAt = new Date();
  await content.save();

  await createNotification({
    userId: content.uploadedBy,
    type: 'upload_approved',
    title: 'Upload Approved',
    message: `Your study material "${content.title}" has been approved and published.`,
    link: `/materials/${content._id}`,
  });

  res.json({ content });
}

export async function rejectContent(req: AuthenticatedRequest, res: Response): Promise<void> {
  const content = await Content.findById(req.params.id);
  if (!content) {
    res.status(404).json({ error: 'Content not found.' });
    return;
  }
  content.status = 'rejected';
  content.rejectionReason = req.body.reason || 'Does not meet platform guidelines.';
  await content.save();

  await createNotification({
    userId: content.uploadedBy,
    type: 'upload_rejected',
    title: 'Upload Rejected',
    message: `Your upload "${content.title}" was rejected: ${content.rejectionReason}`,
    link: '/my-uploads',
  });

  res.json({ content });
}

export async function getStorageOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [stats, users, incompleteCount] = await Promise.all([
    getPlatformStorageStats(),
    User.find().select('username fullName role usedStorageBytes storageQuotaBytes').sort({
      usedStorageBytes: -1,
    }),
    UploadSession.countDocuments({ status: { $in: ['initiated', 'uploading'] } }),
  ]);

  res.json({
    ...stats,
    driver: storageService.getDriver(),
    incompleteSessions: incompleteCount,
    userStorage: users,
  });
}

export async function cleanupIncompleteUploads(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const expiredCount = await expireStaleReservations();
  const stale = await UploadSession.find({
    status: { $in: ['initiated', 'uploading'] },
    expiresAt: { $lt: new Date() },
  });

  for (const s of stale) {
    if (s.isMultipart && s.uploadId) {
      await storageService.abortMultipartUpload(s.objectKey, s.uploadId).catch(() => {});
    }
    s.status = 'expired';
    await s.save();
    await StorageReservation.updateMany(
      { uploadSessionId: s._id, status: 'active' },
      { status: 'expired' }
    );
  }

  res.json({ cleanedSessions: stale.length + expiredCount });
}

export async function detectOrphanedObjects(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const objects = await storageService.listObjectKeys('medvault/');
  const knownKeys = new Set(
    (await Content.find().select('objectKey')).map((c) => c.objectKey)
  );
  const orphaned = objects.filter((o) => !knownKeys.has(o.key));
  res.json({ totalObjects: objects.length, orphanedCount: orphaned.length, orphaned });
}

export async function getAnalytics(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [
    totalUsers,
    activeUsers,
    totalFiles,
    totalsAgg,
    topViewed,
    topDownloaded,
    dailyUploads,
    recentActivity,
    storage,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ status: 'active' }),
    Content.countDocuments(),
    Content.aggregate([
      {
        $group: {
          _id: null,
          totalViews: { $sum: '$viewCount' },
          totalDownloadRequests: { $sum: '$downloadRequestCount' },
          totalDownloadConfirmed: { $sum: '$downloadConfirmedCount' },
        },
      },
    ]),
    Content.find().sort({ viewCount: -1 }).limit(5).select('title mediaType viewCount uploaderUsername'),
    Content.find()
      .sort({ downloadRequestCount: -1 })
      .limit(5)
      .select('title mediaType downloadRequestCount uploaderUsername'),
    Content.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          uploads: { $sum: 1 },
          bytes: { $sum: '$fileSizeBytes' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 30 },
    ]),
    AuditLog.find().sort({ createdAt: -1 }).limit(15),
    getPlatformStorageStats(),
  ]);

  res.json({
    summary: {
      totalUsers,
      activeUsers,
      totalFiles,
      totalViews: totalsAgg[0]?.totalViews || 0,
      totalDownloadRequests: totalsAgg[0]?.totalDownloadRequests || 0,
      totalDownloadConfirmed: totalsAgg[0]?.totalDownloadConfirmed || 0,
    },
    storage,
    topViewed,
    topDownloaded,
    dailyUploads,
    recentActivity,
  });
}

export async function getAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
  const limit = Math.min(200, parseInt(String(req.query.limit || '50'), 10));
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit);
  res.json({ logs });
}

export async function getSettings(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const settings = await getSystemSettings();
  res.json({ settings });
}

export async function updateSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const settings = await getSystemSettings();
  const allowed = [
    'platformName',
    'totalStorageQuotaBytes',
    'defaultUserQuotaBytes',
    'maxFileSizeBytes',
    'requireUploadApproval',
    'enableVideoWatermark',
    'signedUrlExpirySeconds',
    'allowStudentDeleteOwn',
  ];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      (settings as any)[key] = req.body[key];
    }
  }
  settings.updatedBy = req.user!._id as mongoose.Types.ObjectId;
  await settings.save();

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'SETTINGS_UPDATED',
    targetType: 'system',
    ipAddress: getClientIp(req),
  });

  res.json({ settings });
}
