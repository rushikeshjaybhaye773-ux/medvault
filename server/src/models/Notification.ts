import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'new_material'
  | 'upload_completed'
  | 'upload_failed'
  | 'upload_approved'
  | 'upload_rejected'
  | 'access_granted'
  | 'access_revoked'
  | 'access_expiring'
  | 'storage_warning'
  | 'new_shared_file';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'new_material',
        'upload_completed',
        'upload_failed',
        'upload_approved',
        'upload_rejected',
        'access_granted',
        'access_revoked',
        'access_expiring',
        'storage_warning',
        'new_shared_file',
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 150 },
    message: { type: String, required: true, maxlength: 500 },
    link: { type: String, default: null },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
