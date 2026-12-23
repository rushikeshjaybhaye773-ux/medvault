import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { Notification } from '../models/Notification.js';

export async function listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user!._id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ userId: req.user!._id, isRead: false }),
  ]);
  res.json({ notifications, unreadCount });
}

export async function markNotificationRead(req: AuthenticatedRequest, res: Response): Promise<void> {
  await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!._id },
    { isRead: true }
  );
  res.json({ ok: true });
}

export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  await Notification.updateMany({ userId: req.user!._id, isRead: false }, { isRead: true });
  res.json({ ok: true });
}
