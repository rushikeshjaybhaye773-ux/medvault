import mongoose, { Document, Schema } from 'mongoose';

export interface ISubject extends Document {
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  order: number;
  isActive: boolean;
  allowedUsers: mongoose.Types.ObjectId[];
  allowedGroups: mongoose.Types.ObjectId[];
  isPublicToAllAuthorized: boolean;
  createdBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const subjectSchema = new Schema<ISubject>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    description: { type: String, default: '', maxlength: 500 },
    icon: { type: String, default: 'Stethoscope' },
    color: { type: String, default: '#3B82F6' },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    allowedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    allowedGroups: [{ type: Schema.Types.ObjectId, ref: 'UserGroup' }],
    isPublicToAllAuthorized: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const Subject = mongoose.model<ISubject>('Subject', subjectSchema);
