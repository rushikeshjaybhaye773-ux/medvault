import mongoose, { Document, Schema } from 'mongoose';

export interface IFolder extends Document {
  name: string;
  subjectId: mongoose.Types.ObjectId;
  topicId: mongoose.Types.ObjectId | null;
  chapterId: mongoose.Types.ObjectId | null;
  parentFolderId: mongoose.Types.ObjectId | null;
  visibility: 'private' | 'shared_all' | 'selected';
  allowedUsers: mongoose.Types.ObjectId[];
  allowedGroups: mongoose.Types.ObjectId[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const folderSchema = new Schema<IFolder>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', default: null },
    chapterId: { type: Schema.Types.ObjectId, ref: 'Chapter', default: null },
    parentFolderId: { type: Schema.Types.ObjectId, ref: 'Folder', default: null, index: true },
    visibility: {
      type: String,
      enum: ['private', 'shared_all', 'selected'],
      default: 'shared_all',
    },
    allowedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    allowedGroups: [{ type: Schema.Types.ObjectId, ref: 'UserGroup' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

folderSchema.index({ subjectId: 1, parentFolderId: 1, name: 1 });

export const Folder = mongoose.model<IFolder>('Folder', folderSchema);
