import mongoose, { Document, Schema } from 'mongoose';
import { IUserPermissions, defaultDenyPermissions } from './User.js';

export interface IUserGroup extends Document {
  name: string;
  description: string;
  members: mongoose.Types.ObjectId[];
  assignedSubjects: mongoose.Types.ObjectId[];
  permissions: Partial<IUserPermissions>;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userGroupSchema = new Schema<IUserGroup>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 500 },
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    assignedSubjects: [{ type: Schema.Types.ObjectId, ref: 'Subject' }],
    permissions: {
      type: Schema.Types.Mixed,
      default: () => ({ ...defaultDenyPermissions }),
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const UserGroup = mongoose.model<IUserGroup>('UserGroup', userGroupSchema);
