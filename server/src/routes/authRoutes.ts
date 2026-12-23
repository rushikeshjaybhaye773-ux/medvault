import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePassword,
  getMySessions,
  login,
  logout,
  me,
  refresh,
  revokeMySession,
  updatePreferences,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login requests from this IP. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/login', loginLimiter, login);
router.post('/refresh', refresh);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, me);
router.post('/change-password', requireAuth, changePassword);
router.patch('/preferences', requireAuth, updatePreferences);
router.get('/sessions', requireAuth, getMySessions);
router.delete('/sessions/:id', requireAuth, revokeMySession);

export default router;
