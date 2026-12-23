import mongoose from 'mongoose';
import { Content } from '../models/Content.js';
import { StorageReservation } from '../models/StorageReservation.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { UploadSession } from '../models/UploadSession.js';
import { User } from '../models/User.js';

export async function getSystemSettings() {
  let settings = await SystemSettings.findOne({ singletonKey: 'global' });
  if (!settings) {
    settings = await SystemSettings.create({ singletonKey: 'global' });
  }
  return settings;
}

export async function expireStaleReservations(): Promise<number> {
  const now = new Date();
  const expired = await StorageReservation.find({
    status: 'active',
    expiresAt: { $lt: now },
  });
  if (expired.length === 0) return 0;

  const ids = expired.map((r) => r._id);
  const sessionIds = expired.map((r) => r.uploadSessionId);

  await StorageReservation.updateMany({ _id: { $in: ids } }, { status: 'expired' });
  await UploadSession.updateMany(
    { _id: { $in: sessionIds }, status: { $in: ['initiated', 'uploading'] } },
    { status: 'expired' }
  );
  return expired.length;
}

export async function getPlatformStorageStats() {
  await expireStaleReservations();
  const settings = await getSystemSettings();

  const [contentAgg, reservationAgg] = await Promise.all([
    Content.aggregate([
      {
        $group: {
          _id: '$mediaType',
          totalBytes: { $sum: '$fileSizeBytes' },
          count: { $sum: 1 },
        },
      },
    ]),
    StorageReservation.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: null, totalReserved: { $sum: '$reservedBytes' } } },
    ]),
  ]);

  let usedBytes = 0;
  let videoBytes = 0;
  let imageBytes = 0;
  let documentBytes = 0;

  for (const row of contentAgg) {
    usedBytes += row.totalBytes;
    if (row._id === 'video') videoBytes += row.totalBytes;
    else if (row._id === 'image') imageBytes += row.totalBytes;
    else documentBytes += row.totalBytes;
  }

  const reservedBytes = reservationAgg[0]?.totalReserved || 0;
  const totalQuotaBytes = settings.totalStorageQuotaBytes;
  const effectiveUsedBytes = usedBytes + reservedBytes;
  const availableBytes = Math.max(0, totalQuotaBytes - effectiveUsedBytes);
  const usagePercent = totalQuotaBytes > 0 ? Math.round((usedBytes / totalQuotaBytes) * 1000) / 10 : 0;

  return {
    totalQuotaBytes,
    usedBytes,
    reservedBytes,
    availableBytes,
    usagePercent,
    videoBytes,
    imageBytes,
    documentBytes,
    warningLevel:
      usagePercent >= 100 ? 'critical_100' : usagePercent >= 90 ? 'high_90' : usagePercent >= 75 ? 'medium_75' : 'normal',
  };
}

export async function checkAndReserveQuota(
  userId: mongoose.Types.ObjectId,
  uploadSessionId: mongoose.Types.ObjectId,
  fileSizeBytes: number
): Promise<{ allowed: boolean; reason?: string; reservationId?: mongoose.Types.ObjectId }> {
  await expireStaleReservations();

  const [user, settings, stats, userActiveResAgg] = await Promise.all([
    User.findById(userId),
    getSystemSettings(),
    getPlatformStorageStats(),
    StorageReservation.aggregate([
      { $match: { userId, status: 'active' } },
      { $group: { _id: null, total: { $sum: '$reservedBytes' } } },
    ]),
  ]);

  if (!user) return { allowed: false, reason: 'User not found.' };

  if (fileSizeBytes > settings.maxFileSizeBytes) {
    return {
      allowed: false,
      reason: `File exceeds maximum allowed file size of ${Math.round(
        settings.maxFileSizeBytes / (1024 * 1024)
      )} MB.`,
    };
  }

  if (stats.usedBytes + stats.reservedBytes + fileSizeBytes > stats.totalQuotaBytes) {
    return {
      allowed: false,
      reason: 'Platform storage quota exceeded. Please contact an administrator.',
    };
  }

  const userReserved = userActiveResAgg[0]?.total || 0;
  if (
    user.role === 'student' &&
    user.usedStorageBytes + userReserved + fileSizeBytes > user.storageQuotaBytes
  ) {
    return {
      allowed: false,
      reason: 'Your personal storage quota has been reached.',
    };
  }

  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours
  const reservation = await StorageReservation.create({
    userId,
    uploadSessionId,
    reservedBytes: fileSizeBytes,
    status: 'active',
    expiresAt,
  });

  return { allowed: true, reservationId: reservation._id as mongoose.Types.ObjectId };
}
