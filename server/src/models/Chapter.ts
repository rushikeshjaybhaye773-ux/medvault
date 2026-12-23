import mongoose, { Document, Schema } from 'mongoose';

export interface IChapter extends Document {
  subjectId: mongoose.Types.ObjectId;
  topicId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  order: number;
  createdBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const chapterSchema = new Schema<IChapter>(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 500 },
    order: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

chapterSchema.index({ topicId: 1, name: 1 }, { unique: true });

export const Chapter = mongoose.model<IChapter>('Chapter', chapterSchema);
