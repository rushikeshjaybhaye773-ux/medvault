import mongoose, { Document, Schema } from 'mongoose';
import { MediaType } from './Content.js';

export interface IUploadPart {
  partNumber: number;
  etag: string;
}

export interface IUploadSession extends Document {
  userId: mongoose.Types.ObjectId;
  objectKey: string;
  uploadId: string | null; // R2 multipart uploadId
  isMultipart: boolean;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  mediaType: MediaType;
  status: 'initiated' | 'uploading' | 'completed' | 'aborted' | 'expired';
  parts: IUploadPart[];
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const uploadSessionSchema = new Schema<IUploadSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    objectKey: { type: String, required: true, unique: true },
    uploadId: { type: String, default: null },
    isMultipart: { type: Boolean, default: false },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true },
    mediaType: {
      type: String,
      enum: ['video', 'image', 'pdf', 'document', 'presentation'],
      required: true,
    },
    status: {
      type: String,
      enum: ['initiated', 'uploading', 'completed', 'aborted', 'expired'],
      default: 'initiated',
    },
    parts: [
      {
        partNumber: { type: Number, required: true },
        etag: { type: String, required: true },
      },
    ],
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

export const UploadSession = mongoose.model<IUploadSession>('UploadSession', uploadSessionSchema);
