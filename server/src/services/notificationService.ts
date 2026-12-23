import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification.js';

export async function createNotification(params: {
  userId: string | mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
}): Promise<void> {
  try {
    await Notification.create({
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link || null,
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}
