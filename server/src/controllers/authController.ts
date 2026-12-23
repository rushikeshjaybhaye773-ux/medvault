import { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { getEffectivePermissions } from '../middleware/rbac.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { getClientIp, recordAudit } from '../utils/audit.js';
import {
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.js';

const loginSchema = z.object({
  identifier: z.string().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

const preferencesSchema = z.object({
  themePreference: z.enum(['light', 'dark', 'system']).optional(),
  notificationPreferences: z
    .object({
      inApp: z.boolean(),
      email: z.boolean(),
    })
    .optional(),
});

function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  rememberMe: boolean
) {
  const isProd = env.NODE_ENV === 'production';
  const sameSite: 'none' | 'lax' = isProd ? 'none' : 'lax';
  const common = {
    httpOnly: true,
    secure: isProd,
    sameSite,
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
  };

  res.cookie('medvault_access', accessToken, {
    ...common,
    maxAge: 15 * 60 * 1000,
  });

  res.cookie('medvault_refresh', refreshToken, {
    ...common,
    maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response) {
  const isProd = env.NODE_ENV === 'production';
  const common = {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
  };
  res.clearCookie('medvault_access', common);
  res.clearCookie('medvault_refresh', common);
}

export async function login(req: Request, res: Response): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    return;
  }

  const { identifier, password, rememberMe } = parsed.data;
  const ip = getClientIp(req);
  const normalized = identifier.trim().toLowerCase();

  const user = await User.findOne({
    $or: [{ username: normalized }, { email: normalized }],
  }).select('+passwordHash');

  if (!user) {
    await recordAudit({
      actorUsername: normalized,
      action: 'LOGIN_FAILED',
      targetType: 'auth',
      details: { reason: 'user_not_found' },
      ipAddress: ip,
      status: 'failure',
    });
    res.status(401).json({ error: 'Invalid username/email or password.' });
    return;
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    res.status(429).json({
      error: 'Too many failed login attempts. Account temporarily locked for 15 minutes.',
    });
    return;
  }

  const isMatch = await verifyPassword(password, user.passwordHash);
  if (!isMatch) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
    await user.save();

    await recordAudit({
      actorId: user._id,
      actorUsername: user.username,
      action: 'LOGIN_FAILED',
      targetType: 'auth',
      details: { attempts: user.failedLoginAttempts },
      ipAddress: ip,
      status: 'failure',
    });
    res.status(401).json({ error: 'Invalid username/email or password.' });
    return;
  }

  if (user.status !== 'active') {
    await recordAudit({
      actorId: user._id,
      actorUsername: user.username,
      action: 'LOGIN_DENIED_STATUS',
      targetType: 'auth',
      details: { status: user.status },
      ipAddress: ip,
      status: 'denied',
    });
    res.status(403).json({
      error:
        user.status === 'suspended'
          ? 'Your account is suspended. Please contact an administrator.'
          : 'Your account is disabled.',
    });
    return;
  }

  if (user.accessExpiresAt && user.accessExpiresAt < new Date()) {
    res.status(403).json({ error: 'Your access period has expired.' });
    return;
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const expiresAt = new Date(Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000);
  const tokenId = crypto.randomUUID();
  const session = await Session.create({
    userId: user._id,
    refreshTokenHash: 'pending',
    userAgent: req.headers['user-agent'] || 'unknown',
    ipAddress: ip,
    rememberMe,
    expiresAt,
  });

  const refreshToken = signRefreshToken(
    { sub: user._id.toString(), sessionId: session._id.toString(), tokenId },
    rememberMe
  );
  session.refreshTokenHash = hashToken(refreshToken);
  await session.save();

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sessionId: session._id.toString(),
    username: user.username,
  });

  setAuthCookies(res, accessToken, refreshToken, rememberMe);

  const effectivePermissions = await getEffectivePermissions(user);

  await recordAudit({
    actorId: user._id,
    actorUsername: user.username,
    action: 'LOGIN_SUCCESS',
    targetType: 'auth',
    targetId: session._id.toString(),
    ipAddress: ip,
    status: 'success',
  });

  res.json({
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      themePreference: user.themePreference,
      notificationPreferences: user.notificationPreferences,
      storageQuotaBytes: user.storageQuotaBytes,
      usedStorageBytes: user.usedStorageBytes,
      accessExpiresAt: user.accessExpiresAt,
      permissions: effectivePermissions,
    },
  });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.medvault_refresh;
  if (!token) {
    res.status(401).json({ error: 'Refresh token missing.' });
    return;
  }

  try {
    const payload = verifyRefreshToken(token);
    const session = await Session.findById(payload.sessionId);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      clearAuthCookies(res);
      res.status(401).json({ error: 'Session expired or revoked.' });
      return;
    }

    if (session.refreshTokenHash !== hashToken(token)) {
      // Possible token reuse attack: revoke session
      session.revokedAt = new Date();
      session.revokedReason = 'refresh_token_reuse_detected';
      await session.save();
      clearAuthCookies(res);
      res.status(401).json({ error: 'Session invalidated for security.' });
      return;
    }

    const user = await User.findById(payload.sub);
    if (!user || user.status !== 'active') {
      clearAuthCookies(res);
      res.status(403).json({ error: 'Account unavailable.' });
      return;
    }

    const newRefreshToken = signRefreshToken(
      { sub: user._id.toString(), sessionId: session._id.toString(), tokenId: crypto.randomUUID() },
      session.rememberMe
    );
    session.refreshTokenHash = hashToken(newRefreshToken);
    await session.save();

    const newAccessToken = signAccessToken({
      sub: user._id.toString(),
      role: user.role,
      sessionId: session._id.toString(),
      username: user.username,
    });

    setAuthCookies(res, newAccessToken, newRefreshToken, session.rememberMe);
    res.json({ ok: true });
  } catch {
    clearAuthCookies(res);
    res.status(401).json({ error: 'Invalid refresh token.' });
  }
}

export async function logout(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (req.sessionId) {
    await Session.findByIdAndUpdate(req.sessionId, {
      revokedAt: new Date(),
      revokedReason: 'user_logout',
    });
  }
  if (req.user) {
    await recordAudit({
      actorId: req.user._id,
      actorUsername: req.user.username,
      action: 'LOGOUT',
      targetType: 'auth',
      ipAddress: getClientIp(req),
    });
  }
  clearAuthCookies(res);
  res.json({ ok: true });
}

export async function me(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const effectivePermissions = await getEffectivePermissions(user);
  res.json({
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      themePreference: user.themePreference,
      notificationPreferences: user.notificationPreferences,
      storageQuotaBytes: user.storageQuotaBytes,
      usedStorageBytes: user.usedStorageBytes,
      accessExpiresAt: user.accessExpiresAt,
      lastLoginAt: user.lastLoginAt,
      permissions: effectivePermissions,
    },
  });
}

export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password' });
    return;
  }

  const user = await User.findById(req.user!._id).select('+passwordHash');
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = await hashPassword(parsed.data.newPassword);
  user.mustChangePassword = false;
  await user.save();

  await recordAudit({
    actorId: user._id,
    actorUsername: user.username,
    action: 'PASSWORD_CHANGED',
    targetType: 'user',
    targetId: user._id.toString(),
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true, message: 'Password updated successfully.' });
}

export async function updatePreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences.' });
    return;
  }

  const user = req.user!;
  if (parsed.data.themePreference) {
    user.themePreference = parsed.data.themePreference;
  }
  if (parsed.data.notificationPreferences) {
    user.notificationPreferences = parsed.data.notificationPreferences;
  }
  await user.save();

  res.json({
    themePreference: user.themePreference,
    notificationPreferences: user.notificationPreferences,
  });
}

export async function getMySessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const sessions = await Session.find({
    userId: req.user!._id,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select('-refreshTokenHash')
    .sort({ createdAt: -1 });

  res.json({
    sessions: sessions.map((s) => ({
      ...s.toObject(),
      isCurrent: s._id.toString() === req.sessionId,
    })),
  });
}

export async function revokeMySession(req: AuthenticatedRequest, res: Response): Promise<void> {
  const session = await Session.findOne({
    _id: req.params.id,
    userId: req.user!._id,
  });
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  session.revokedAt = new Date();
  session.revokedReason = 'revoked_by_user';
  await session.save();
  res.json({ ok: true });
}
