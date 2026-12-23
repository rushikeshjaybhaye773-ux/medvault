import mongoose, { Document, Schema } from 'mongoose';

export interface IAccessPermission extends Document {
  targetType: 'subject' | 'folder' | 'content';
  targetId: mongoose.Types.ObjectId;
  granteeType: 'user' | 'group';
  granteeId: mongoose.Types.ObjectId;
  canView: boolean;
  canDownload: boolean;
  canUpload: boolean;
  expiresAt: Date | null;
  grantedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const accessPermissionSchema = new Schema<IAccessPermission>(
  {
    targetType: { type: String, enum: ['subject', 'folder', 'content'], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true, index: true },
    granteeType: { type: String, enum: ['user', 'group'], required: true },
    granteeId: { type: Schema.Types.ObjectId, required: true, index: true },
    canView: { type: Boolean, default: true },
    canDownload: { type: Boolean, default: false },
    canUpload: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null, index: true },
    grantedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

accessPermissionSchema.index(
  { targetType: 1, targetId: 1, granteeType: 1, granteeId: 1 },
  { unique: true }
);

export const AccessPermission = mongoose.model<IAccessPermission>(
  'AccessPermission',
  accessPermissionSchema
);
