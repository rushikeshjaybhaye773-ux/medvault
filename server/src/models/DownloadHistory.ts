import mongoose, { Document, Schema } from 'mongoose';

export interface IDownloadHistory extends Document {
  userId: mongoose.Types.ObjectId;
  contentId: mongoose.Types.ObjectId;
  contentTitle: string;
  mediaType: string;
  fileSizeBytes: number;
  status: 'authorized_requested' | 'confirmed_completed';
  ipAddress: string;
  userAgent: string;
  createdAt: Date;
}

const downloadHistorySchema = new Schema<IDownloadHistory>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'Content', required: true, index: true },
    contentTitle: { type: String, required: true },
    mediaType: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true },
    status: {
      type: String,
      enum: ['authorized_requested', 'confirmed_completed'],
      default: 'authorized_requested',
    },
    ipAddress: { type: String, default: 'unknown' },
    userAgent: { type: String, default: 'unknown' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

downloadHistorySchema.index({ createdAt: -1 });

export const DownloadHistory = mongoose.model<IDownloadHistory>(
  'DownloadHistory',
  downloadHistorySchema
);
