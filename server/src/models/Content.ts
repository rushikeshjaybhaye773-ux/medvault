import mongoose, { Document, Schema } from 'mongoose';

export type MediaType = 'video' | 'image' | 'pdf' | 'document' | 'presentation';
export type ContentVisibility = 'private' | 'shared_all' | 'selected';
export type ContentStatus = 'draft' | 'pending_approval' | 'published' | 'rejected' | 'archived';

export interface IContent extends Document {
  title: string;
  description: string;
  mediaType: MediaType;
  mimeType: string;
  originalFileName: string;
  extension: string;
  fileSizeBytes: number;
  objectKey: string;
  thumbnailKey: string | null;
  durationSeconds: number | null;
  tags: string[];
  subjectId: mongoose.Types.ObjectId;
  topicId: mongoose.Types.ObjectId | null;
  chapterId: mongoose.Types.ObjectId | null;
  folderId: mongoose.Types.ObjectId | null;
  uploadedBy: mongoose.Types.ObjectId;
  uploaderUsername: string;
  visibility: ContentVisibility;
  allowedUsers: mongoose.Types.ObjectId[];
  allowedGroups: mongoose.Types.ObjectId[];
  status: ContentStatus;
  rejectionReason: string | null;
  approvedBy: mongoose.Types.ObjectId | null;
  approvedAt: Date | null;
  checksum: string | null;
  viewCount: number;
  downloadRequestCount: number;
  downloadConfirmedCount: number;
  isCompatiblePlayback: boolean;
  conversionNote: string | null;
  deidentifiedConfirmed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const contentSchema = new Schema<IContent>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 2000 },
    mediaType: {
      type: String,
      enum: ['video', 'image', 'pdf', 'document', 'presentation'],
      required: true,
      index: true,
    },
    mimeType: { type: String, required: true },
    originalFileName: { type: String, required: true },
    extension: { type: String, required: true, lowercase: true },
    fileSizeBytes: { type: Number, required: true, min: 1 },
    objectKey: { type: String, required: true, unique: true },
    thumbnailKey: { type: String, default: null },
    durationSeconds: { type: Number, default: null },
    tags: [{ type: String, trim: true, lowercase: true }],
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', default: null },
    chapterId: { type: Schema.Types.ObjectId, ref: 'Chapter', default: null },
    folderId: { type: Schema.Types.ObjectId, ref: 'Folder', default: null, index: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    uploaderUsername: { type: String, required: true },
    visibility: {
      type: String,
      enum: ['private', 'shared_all', 'selected'],
      default: 'shared_all',
      index: true,
    },
    allowedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    allowedGroups: [{ type: Schema.Types.ObjectId, ref: 'UserGroup' }],
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'published', 'rejected', 'archived'],
      default: 'published',
      index: true,
    },
    rejectionReason: { type: String, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    checksum: { type: String, default: null, index: true },
    viewCount: { type: Number, default: 0 },
    downloadRequestCount: { type: Number, default: 0 },
    downloadConfirmedCount: { type: Number, default: 0 },
    isCompatiblePlayback: { type: Boolean, default: true },
    conversionNote: { type: String, default: null },
    deidentifiedConfirmed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

contentSchema.index({ title: 'text', description: 'text', tags: 'text', uploaderUsername: 'text' });
contentSchema.index({ createdAt: -1 });

export const Content = mongoose.model<IContent>('Content', contentSchema);
