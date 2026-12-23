import mongoose, { Document, Schema } from 'mongoose';

export interface IWatchProgress extends Document {
  userId: mongoose.Types.ObjectId;
  contentId: mongoose.Types.ObjectId;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  lastWatchedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const watchProgressSchema = new Schema<IWatchProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'Content', required: true },
    positionSeconds: { type: Number, default: 0, min: 0 },
    durationSeconds: { type: Number, default: 0, min: 0 },
    completed: { type: Boolean, default: false },
    lastWatchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

watchProgressSchema.index({ userId: 1, contentId: 1 }, { unique: true });

export const WatchProgress = mongoose.model<IWatchProgress>('WatchProgress', watchProgressSchema);
