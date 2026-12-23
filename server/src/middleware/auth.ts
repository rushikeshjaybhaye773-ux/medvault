import { NextFunction, Request, Response } from 'express';
import { Session } from '../models/Session.js';
import { IUser, User, UserRole } from '../models/User.js';
import { verifyAccessToken } from '../utils/crypto.js';

export interface AuthenticatedRequest extends Request {
  user?: IUser;
  sessionId?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let token: string | undefined = req.cookies?.medvault_access;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7);
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const payload = verifyAccessToken(token);
    const [user, session] = await Promise.all([
      User.findById(payload.sub),
      Session.findById(payload.sessionId),
    ]);

    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      res.status(401).json({ error: 'Session has been revoked or expired.' });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({
        error:
          user.status === 'suspended'
            ? 'Your account has been suspended. Contact an administrator.'
            : 'Your account is disabled.',
      });
      return;
    }

    if (user.accessExpiresAt && user.accessExpiresAt < new Date()) {
      res.status(403).json({
        error: 'Your access period has expired. Contact an administrator.',
      });
      return;
    }

    req.user = user;
    req.sessionId = session._id.toString();
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient role privileges.' });
      return;
    }
    next();
  };
}

export function requirePasswordChanged(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (req.user?.mustChangePassword) {
    res.status(403).json({
      error: 'Password change required on first login.',
      code: 'MUST_CHANGE_PASSWORD',
    });
    return;
  }
  next();
}
