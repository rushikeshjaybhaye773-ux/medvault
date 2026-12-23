import { Request } from 'express';
import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';

export interface AuditParams {
  actorId?: string | mongoose.Types.ObjectId | null;
  actorUsername?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  status?: 'success' | 'failure' | 'denied';
}

export async function recordAudit(params: AuditParams): Promise<void> {
  try {
    await AuditLog.create({
      actorId: params.actorId || null,
      actorUsername: params.actorUsername || 'system',
      action: params.action,
      targetType: params.targetType || 'system',
      targetId: params.targetId || '',
      details: params.details || {},
      ipAddress: params.ipAddress || 'unknown',
      status: params.status || 'success',
    });
  } catch (err) {
    console.error('AuditLog write error:', err);
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}
