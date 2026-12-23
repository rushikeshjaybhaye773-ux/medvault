import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'super_admin' | 'admin' | 'student';
export type AccountStatus = 'active' | 'suspended' | 'disabled';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface IUserPermissions {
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

export interface IUser extends Document {
  username: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  permissions: IUserPermissions;
  assignedSubjects: mongoose.Types.ObjectId[];
  assignedFolders: mongoose.Types.ObjectId[];
  groups: mongoose.Types.ObjectId[];
  accessExpiresAt: Date | null;
  storageQuotaBytes: number;
  usedStorageBytes: number;
  mustChangePassword: boolean;
  themePreference: ThemePreference;
  notificationPreferences: {
    inApp: boolean;
    email: boolean;
  };
  lastLoginAt: Date | null;
  failedLoginAttempts: number;
  lockUntil: Date | null;
  createdBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export const defaultDenyPermissions: IUserPermissions = {
  canViewVideos: false,
  canUploadVideos: false,
  canDownloadVideos: false,
  canViewImages: false,
  canUploadImages: false,
  canDownloadImages: false,
  canViewDocuments: false,
  canUploadDocuments: false,
  canDownloadDocuments: false,
  canCreateFolders: false,
  canEditOwnUploads: false,
  canDeleteOwnUploads: false,
  canShareContent: false,
};

export const fullPermissions: IUserPermissions = {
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

const permissionsSchema = new Schema<IUserPermissions>(
  {
    canViewVideos: { type: Boolean, default: false },
    canUploadVideos: { type: Boolean, default: false },
    canDownloadVideos: { type: Boolean, default: false },
    canViewImages: { type: Boolean, default: false },
    canUploadImages: { type: Boolean, default: false },
    canDownloadImages: { type: Boolean, default: false },
    canViewDocuments: { type: Boolean, default: false },
    canUploadDocuments: { type: Boolean, default: false },
    canDownloadDocuments: { type: Boolean, default: false },
    canCreateFolders: { type: Boolean, default: false },
    canEditOwnUploads: { type: Boolean, default: false },
    canDeleteOwnUploads: { type: Boolean, default: false },
    canShareContent: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 40,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'student'],
      default: 'student',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'disabled'],
      default: 'active',
      required: true,
    },
    permissions: {
      type: permissionsSchema,
      default: () => ({ ...defaultDenyPermissions }),
    },
    assignedSubjects: [{ type: Schema.Types.ObjectId, ref: 'Subject' }],
    assignedFolders: [{ type: Schema.Types.ObjectId, ref: 'Folder' }],
    groups: [{ type: Schema.Types.ObjectId, ref: 'UserGroup' }],
    accessExpiresAt: { type: Date, default: null },
    storageQuotaBytes: { type: Number, default: 1073741824 }, // 1 GB default per user
    usedStorageBytes: { type: Number, default: 0, min: 0 },
    mustChangePassword: { type: Boolean, default: true },
    themePreference: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
    },
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
    },
    lastLoginAt: { type: Date, default: null },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, status: 1 });
userSchema.index({ accessExpiresAt: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
