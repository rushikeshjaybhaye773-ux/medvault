import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import {
  canAccessFolder,
  canAccessSubject,
  getEffectivePermissions,
  isAdminRole,
} from '../middleware/rbac.js';
import { Chapter } from '../models/Chapter.js';
import { Content } from '../models/Content.js';
import { Folder } from '../models/Folder.js';
import { Subject } from '../models/Subject.js';
import { Topic } from '../models/Topic.js';
import { getClientIp, recordAudit } from '../utils/audit.js';

const subjectSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional().default(''),
  icon: z.string().optional().default('Stethoscope'),
  color: z.string().optional().default('#3B82F6'),
  isPublicToAllAuthorized: z.boolean().optional().default(true),
});

const topicSchema = z.object({
  subjectId: z.string(),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
});

const chapterSchema = z.object({
  subjectId: z.string(),
  topicId: z.string(),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
});

const folderSchema = z.object({
  name: z.string().min(1).max(120),
  subjectId: z.string(),
  topicId: z.string().nullable().optional(),
  chapterId: z.string().nullable().optional(),
  parentFolderId: z.string().nullable().optional(),
  visibility: z.enum(['private', 'shared_all', 'selected']).optional().default('shared_all'),
  allowedUsers: z.array(z.string()).optional().default([]),
  allowedGroups: z.array(z.string()).optional().default([]),
});

export async function listSubjects(req: AuthenticatedRequest, res: Response): Promise<void> {
  const subjects = await Subject.find({ isActive: true }).sort({ order: 1, name: 1 });
  const accessible = [];
  for (const s of subjects) {
    if (await canAccessSubject(req.user!, s)) {
      accessible.push(s);
    }
  }
  res.json({ subjects: accessible });
}

export async function createSubject(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = subjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject' });
    return;
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const subject = await Subject.create({
    ...parsed.data,
    slug,
    createdBy: req.user!._id,
  });

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'SUBJECT_CREATED',
    targetType: 'subject',
    targetId: subject._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ subject });
}

export async function updateSubject(req: AuthenticatedRequest, res: Response): Promise<void> {
  const subject = await Subject.findById(req.params.id);
  if (!subject) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }
  Object.assign(subject, req.body);
  await subject.save();
  res.json({ subject });
}

export async function getSubjectDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
  const subject = await Subject.findById(req.params.id);
  if (!subject) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }
  if (!(await canAccessSubject(req.user!, subject))) {
    res.status(403).json({ error: 'Access denied to this subject.' });
    return;
  }

  const [topics, chapters, allFolders] = await Promise.all([
    Topic.find({ subjectId: subject._id }).sort({ order: 1, name: 1 }),
    Chapter.find({ subjectId: subject._id }).sort({ order: 1, name: 1 }),
    Folder.find({ subjectId: subject._id, parentFolderId: null }).sort({ name: 1 }),
  ]);

  const folders = [];
  for (const f of allFolders) {
    if (await canAccessFolder(req.user!, f)) {
      folders.push(f);
    }
  }

  res.json({ subject, topics, chapters, folders });
}

export async function createTopic(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = topicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid topic' });
    return;
  }
  const topic = await Topic.create({ ...parsed.data, createdBy: req.user!._id });
  res.status(201).json({ topic });
}

export async function createChapter(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = chapterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chapter' });
    return;
  }
  const chapter = await Chapter.create({ ...parsed.data, createdBy: req.user!._id });
  res.status(201).json({ chapter });
}

export async function listFolders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const filter: Record<string, unknown> = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.parentFolderId) {
    filter.parentFolderId = req.query.parentFolderId === 'null' ? null : req.query.parentFolderId;
  }

  const allFolders = await Folder.find(filter).sort({ name: 1 });
  const folders = [];
  for (const f of allFolders) {
    if (await canAccessFolder(req.user!, f)) {
      folders.push(f);
    }
  }
  res.json({ folders });
}

export async function getFolderDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
  const folder = await Folder.findById(req.params.id).populate('subjectId', 'name slug color');
  if (!folder) {
    res.status(404).json({ error: 'Folder not found.' });
    return;
  }
  if (!(await canAccessFolder(req.user!, folder))) {
    res.status(403).json({ error: 'Access denied to this folder.' });
    return;
  }

  // Build breadcrumbs
  const breadcrumbs = [];
  let cursor: any = folder;
  let depth = 0;
  while (cursor && depth < 10) {
    breadcrumbs.unshift({ _id: cursor._id, name: cursor.name });
    if (cursor.parentFolderId) {
      cursor = await Folder.findById(cursor.parentFolderId).select('name parentFolderId');
    } else {
      cursor = null;
    }
    depth++;
  }

  const rawChildren = await Folder.find({ parentFolderId: folder._id }).sort({ name: 1 });
  const subfolders = [];
  for (const sf of rawChildren) {
    if (await canAccessFolder(req.user!, sf)) {
      subfolders.push(sf);
    }
  }

  res.json({ folder, breadcrumbs, subfolders });
}

export async function createFolder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const perms = await getEffectivePermissions(req.user!);
  if (!isAdminRole(req.user!) && !perms.canCreateFolders) {
    res.status(403).json({ error: 'You do not have permission to create folders.' });
    return;
  }

  const parsed = folderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid folder data' });
    return;
  }

  const subject = await Subject.findById(parsed.data.subjectId);
  if (!subject || !(await canAccessSubject(req.user!, subject))) {
    res.status(403).json({ error: 'Cannot create folder in an unauthorized subject.' });
    return;
  }

  const folder = await Folder.create({
    ...parsed.data,
    topicId: parsed.data.topicId || null,
    chapterId: parsed.data.chapterId || null,
    parentFolderId: parsed.data.parentFolderId || null,
    createdBy: req.user!._id,
  });

  await recordAudit({
    actorId: req.user!._id,
    actorUsername: req.user!.username,
    action: 'FOLDER_CREATED',
    targetType: 'folder',
    targetId: folder._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ folder });
}

export async function updateFolder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const folder = await Folder.findById(req.params.id);
  if (!folder) {
    res.status(404).json({ error: 'Folder not found.' });
    return;
  }

  if (!isAdminRole(req.user!) && folder.createdBy.toString() !== req.user!._id.toString()) {
    res.status(403).json({ error: 'Only admins or the folder creator can modify this folder.' });
    return;
  }

  if (req.body.name) folder.name = req.body.name;
  if (req.body.parentFolderId !== undefined) folder.parentFolderId = req.body.parentFolderId || null;
  if (req.body.visibility) folder.visibility = req.body.visibility;
  if (req.body.allowedUsers) folder.allowedUsers = req.body.allowedUsers;
  if (req.body.allowedGroups) folder.allowedGroups = req.body.allowedGroups;
  await folder.save();

  res.json({ folder });
}

export async function deleteFolder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const folder = await Folder.findById(req.params.id);
  if (!folder) {
    res.status(404).json({ error: 'Folder not found.' });
    return;
  }
  if (!isAdminRole(req.user!) && folder.createdBy.toString() !== req.user!._id.toString()) {
    res.status(403).json({ error: 'Unauthorized to delete this folder.' });
    return;
  }

  const [childFolders, childContent] = await Promise.all([
    Folder.countDocuments({ parentFolderId: folder._id }),
    Content.countDocuments({ folderId: folder._id }),
  ]);

  if (childFolders > 0 || childContent > 0) {
    res.status(400).json({ error: 'Folder is not empty. Move or delete its contents first.' });
    return;
  }

  await folder.deleteOne();
  res.json({ ok: true });
}
