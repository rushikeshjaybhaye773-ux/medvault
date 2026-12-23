export type UserRole = 'super_admin' | 'admin' | 'student';
export type AccountStatus = 'active' | 'suspended' | 'disabled';
export type ThemePreference = 'light' | 'dark' | 'system';
export type MediaType = 'video' | 'image' | 'pdf' | 'document' | 'presentation';
export type ContentVisibility = 'private' | 'shared_all' | 'selected';
export type ContentStatus = 'draft' | 'pending_approval' | 'published' | 'rejected' | 'archived';

export interface UserPermissions {
  canViewVideos: boolean;
  canUploadVideos: boolean;
  canDownloadVideos: boolean;
  canViewImages: boolean;
  canUploadImages: boolean;
  canDownloadImages: boolean;
  canViewDocuments: boolean;
  canUploadDocuments: boolean;
  canDownloadDocuments: boolean;
  canCreateFolders: boolean;
  canEditOwnUploads: boolean;
  canDeleteOwnUploads: boolean;
  canShareContent: boolean;
}

export interface User {
  id: string;
  _id?: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword: boolean;
  themePreference: ThemePreference;
  notificationPreferences: {
    inApp: boolean;
    email: boolean;
  };
  storageQuotaBytes: number;
  usedStorageBytes: number;
  accessExpiresAt: string | null;
  lastLoginAt?: string | null;
  permissions: UserPermissions;
  uploadedFileCount?: number;
  downloadCount?: number;
}

export interface Subject {
  _id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  order: number;
  isActive: boolean;
  isPublicToAllAuthorized: boolean;
}

export interface Topic {
  _id: string;
  subjectId: string;
  name: string;
  description: string;
}

export interface Chapter {
  _id: string;
  subjectId: string;
  topicId: string;
  name: string;
  description: string;
}

export interface Folder {
  _id: string;
  name: string;
  subjectId: string | { _id: string; name: string; slug: string; color: string };
  topicId?: string | null;
  chapterId?: string | null;
  parentFolderId?: string | null;
  visibility: ContentVisibility;
  createdBy: string;
  createdAt: string;
}

export interface ContentItem {
  _id: string;
  title: string;
  description: string;
  mediaType: MediaType;
  mimeType: string;
  originalFileName: string;
  extension: string;
  fileSizeBytes: number;
  objectKey: string;
  durationSeconds?: number | null;
  tags: string[];
  subjectId: { _id: string; name: string; slug: string; color: string } | string;
  topicId?: { _id: string; name: string } | string | null;
  chapterId?: { _id: string; name: string } | string | null;
  folderId?: { _id: string; name: string } | string | null;
  uploadedBy: string;
  uploaderUsername: string;
  visibility: ContentVisibility;
  status: ContentStatus;
  rejectionReason?: string | null;
  viewCount: number;
  downloadRequestCount: number;
  downloadConfirmedCount: number;
  isCompatiblePlayback: boolean;
  conversionNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}
