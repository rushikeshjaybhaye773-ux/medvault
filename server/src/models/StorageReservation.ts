import mongoose, { Document, Schema } from 'mongoose';

export interface IStorageReservation extends Document {
  userId: mongoose.Types.ObjectId;
  uploadSessionId: mongoose.Types.ObjectId;
  reservedBytes: number;
  status: 'active' | 'committed' | 'released' | 'expired';
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const storageReservationSchema = new Schema<IStorageReservation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    uploadSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'UploadSession',
      required: true,
      index: true,
    },
    reservedBytes: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['active', 'committed', 'released', 'expired'],
      default: 'active',
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

export const StorageReservation = mongoose.model<IStorageReservation>(
  'StorageReservation',
  storageReservationSchema
);
