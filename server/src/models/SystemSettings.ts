import mongoose, { Document, Schema } from 'mongoose';

export interface ISystemSettings extends Document {
  singletonKey: string;
  platformName: string;
  totalStorageQuotaBytes: number;
  defaultUserQuotaBytes: number;
  maxFileSizeBytes: number;
  requireUploadApproval: boolean;
  enableVideoWatermark: boolean;
  signedUrlExpirySeconds: number;
  allowStudentDeleteOwn: boolean;
  updatedBy: mongoose.Types.ObjectId | null;
  updatedAt: Date;
}

const systemSettingsSchema = new Schema<ISystemSettings>(
  {
    singletonKey: { type: String, default: 'global', unique: true },
    platformName: { type: String, default: 'MedVault – Private MD Learning Portal' },
    totalStorageQuotaBytes: { type: Number, default: 10737418240 }, // 10 GB
    defaultUserQuotaBytes: { type: Number, default: 1073741824 }, // 1 GB
    maxFileSizeBytes: { type: Number, default: 2147483648 }, // 2 GB
    requireUploadApproval: { type: Boolean, default: false },
    enableVideoWatermark: { type: Boolean, default: true },
    signedUrlExpirySeconds: { type: Number, default: 300 },
    allowStudentDeleteOwn: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const SystemSettings = mongoose.model<ISystemSettings>(
  'SystemSettings',
  systemSettingsSchema
);
