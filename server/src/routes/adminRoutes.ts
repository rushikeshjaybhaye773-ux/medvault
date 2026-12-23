import { Router } from 'express';
import {
  approveContent,
  cleanupIncompleteUploads,
  createGroup,
  createUser,
  deleteUser,
  detectOrphanedObjects,
  getAnalytics,
  getAuditLogs,
  getSettings,
  getStorageOverview,
  getUserDetails,
  grantAccessPermission,
  listAccessPermissions,
  listGroups,
  listPendingApprovals,
  listUsers,
  rejectContent,
  resetUserPassword,
  revokeAccessPermission,
  revokeUserSessions,
  updateSettings,
  updateUser,
} from '../controllers/adminController.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requirePasswordChanged, requireRole('super_admin', 'admin'));

router.get('/users', listUsers);
router.post('/users', createUser);
router.get('/users/:id', getUserDetails);
router.patch('/users/:id', updateUser);
router.post('/users/:id/reset-password', resetUserPassword);
router.post('/users/:id/revoke-sessions', revokeUserSessions);
router.delete('/users/:id', deleteUser);

router.get('/groups', listGroups);
router.post('/groups', createGroup);

router.get('/permissions', listAccessPermissions);
router.post('/permissions', grantAccessPermission);
router.delete('/permissions/:id', revokeAccessPermission);

router.get('/approvals', listPendingApprovals);
router.post('/approvals/:id/approve', approveContent);
router.post('/approvals/:id/reject', rejectContent);

router.get('/storage', getStorageOverview);
router.post('/storage/cleanup', cleanupIncompleteUploads);
router.get('/storage/orphans', detectOrphanedObjects);

router.get('/analytics', getAnalytics);
router.get('/audit-logs', getAuditLogs);

router.get('/settings', getSettings);
router.patch('/settings', requireRole('super_admin'), updateSettings);

export default router;
