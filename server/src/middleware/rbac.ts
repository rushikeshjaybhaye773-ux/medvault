import mongoose from 'mongoose';
import { AccessPermission } from '../models/AccessPermission.js';
import { IContent, MediaType } from '../models/Content.js';
import { IFolder } from '../models/Folder.js';
import { ISubject } from '../models/Subject.js';
import { IUser, IUserPermissions } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';

export function isAdminRole(user: IUser): boolean {
  return user.role === 'super_admin' || user.role === 'admin';
}

export async function getEffectivePermissions(user: IUser): Promise<IUserPermissions> {
  if (isAdminRole(user)) {
    return {
      canViewVideos: true,
      canUploadVideos: true,
      canDownloadVideos: true,
      canViewImages: true,
      canUploadImages: true,
      canDownloadImages: true,
      canViewDocuments: true,
      canUploadDocuments: true,
      canDownloadDocuments: true,
      canCreateFolders: true,
      canEditOwnUploads: true,
      canDeleteOwnUploads: true,
      canShareContent: true,
    };
  }

  const base: IUserPermissions = {
    canViewVideos: Boolean(user.permissions?.canViewVideos),
    canUploadVideos: Boolean(user.permissions?.canUploadVideos),
    canDownloadVideos: Boolean(user.permissions?.canDownloadVideos),
    canViewImages: Boolean(user.permissions?.canViewImages),
    canUploadImages: Boolean(user.permissions?.canUploadImages),
    canDownloadImages: Boolean(user.permissions?.canDownloadImages),
    canViewDocuments: Boolean(user.permissions?.canViewDocuments),
    canUploadDocuments: Boolean(user.permissions?.canUploadDocuments),
    canDownloadDocuments: Boolean(user.permissions?.canDownloadDocuments),
    canCreateFolders: Boolean(user.permissions?.canCreateFolders),
    canEditOwnUploads: Boolean(user.permissions?.canEditOwnUploads),
    canDeleteOwnUploads: Boolean(user.permissions?.canDeleteOwnUploads),
    canShareContent: Boolean(user.permissions?.canShareContent),
  };

  if (user.groups && user.groups.length > 0) {
    const groups = await UserGroup.find({ _id: { $in: user.groups } });
    for (const g of groups) {
      if (g.permissions) {
        (Object.keys(base) as Array<keyof IUserPermissions>).forEach((key) => {
          if (g.permissions[key]) base[key] = true;
        });
      }
    }
  }

  return base;
}

export function canUploadMediaType(perms: IUserPermissions, mediaType: MediaType): boolean {
  switch (mediaType) {
    case 'video':
      return perms.canUploadVideos;
    case 'image':
      return perms.canUploadImages;
    case 'pdf':
    case 'document':
    case 'presentation':
      return perms.canUploadDocuments;
    default:
      return false;
  }
}

export function canViewMediaType(perms: IUserPermissions, mediaType: MediaType): boolean {
  switch (mediaType) {
    case 'video':
      return perms.canViewVideos;
    case 'image':
      return perms.canViewImages;
    case 'pdf':
    case 'document':
    case 'presentation':
      return perms.canViewDocuments;
    default:
      return false;
  }
}

export function canDownloadMediaType(perms: IUserPermissions, mediaType: MediaType): boolean {
  switch (mediaType) {
    case 'video':
      return perms.canDownloadVideos;
    case 'image':
      return perms.canDownloadImages;
    case 'pdf':
    case 'document':
    case 'presentation':
      return perms.canDownloadDocuments;
    default:
      return false;
  }
}

async function hasExplicitGrant(
  user: IUser,
  targetType: 'subject' | 'folder' | 'content',
  targetId: mongoose.Types.ObjectId,
  action: 'view' | 'download' | 'upload'
): Promise<boolean> {
  const now = new Date();
  const groupIds = user.groups || [];
  const grants = await AccessPermission.find({
    targetType,
    targetId,
    $or: [
      { granteeType: 'user', granteeId: user._id },
      { granteeType: 'group', granteeId: { $in: groupIds } },
    ],
  });

  return grants.some((g) => {
    if (g.expiresAt && g.expiresAt < now) return false;
    if (action === 'view') return g.canView;
    if (action === 'download') return g.canDownload;
    if (action === 'upload') return g.canUpload;
    return false;
  });
}

export async function canAccessSubject(user: IUser, subject: ISubject): Promise<boolean> {
  if (isAdminRole(user)) return true;
  if (!subject.isActive) return false;
  if (subject.isPublicToAllAuthorized) return true;

  const userIdStr = user._id.toString();
  if (user.assignedSubjects.some((id) => id.toString() === userIdStr)) return true;
  if (user.assignedSubjects.some((id) => id.toString() === subject._id.toString())) return true;
  if (subject.allowedUsers.some((id) => id.toString() === userIdStr)) return true;

  const userGroupStrs = new Set((user.groups || []).map((g) => g.toString()));
  if (subject.allowedGroups.some((g) => userGroupStrs.has(g.toString()))) return true;

  return hasExplicitGrant(user, 'subject', subject._id as mongoose.Types.ObjectId, 'view');
}

export async function canAccessFolder(user: IUser, folder: IFolder): Promise<boolean> {
  if (isAdminRole(user)) return true;
  if (folder.createdBy.toString() === user._id.toString()) return true;
  if (folder.visibility === 'shared_all') return true;

  const userIdStr = user._id.toString();
  if (user.assignedFolders.some((id) => id.toString() === folder._id.toString())) return true;
  if (folder.allowedUsers.some((id) => id.toString() === userIdStr)) return true;

  const userGroupStrs = new Set((user.groups || []).map((g) => g.toString()));
  if (folder.allowedGroups.some((g) => userGroupStrs.has(g.toString()))) return true;

  return hasExplicitGrant(user, 'folder', folder._id as mongoose.Types.ObjectId, 'view');
}

export async function canViewContent(user: IUser, content: IContent): Promise<boolean> {
  if (isAdminRole(user)) return true;

  const isOwner = content.uploadedBy.toString() === user._id.toString();
  if (isOwner) return true;

  if (content.status !== 'published') return false;

  const perms = await getEffectivePermissions(user);
  if (!canViewMediaType(perms, content.mediaType)) {
    const explicitView = await hasExplicitGrant(
      user,
      'content',
      content._id as mongoose.Types.ObjectId,
      'view'
    );
    if (!explicitView) return false;
  }

  if (content.visibility === 'private') return false;
  if (content.visibility === 'shared_all') return true;

  const userIdStr = user._id.toString();
  if (content.allowedUsers.some((id) => id.toString() === userIdStr)) return true;

  const userGroupStrs = new Set((user.groups || []).map((g) => g.toString()));
  if (content.allowedGroups.some((g) => userGroupStrs.has(g.toString()))) return true;

  return hasExplicitGrant(user, 'content', content._id as mongoose.Types.ObjectId, 'view');
}

export async function canDownloadContent(user: IUser, content: IContent): Promise<boolean> {
  if (isAdminRole(user)) return true;

  const canView = await canViewContent(user, content);
  if (!canView) return false;

  const perms = await getEffectivePermissions(user);
  if (canDownloadMediaType(perms, content.mediaType)) return true;

  return hasExplicitGrant(user, 'content', content._id as mongoose.Types.ObjectId, 'download');
}
