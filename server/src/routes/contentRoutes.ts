import { Router } from 'express';
import {
  abortUpload,
  completeUpload,
  confirmDownload,
  deleteContent,
  getContentById,
  getDashboardSummary,
  getDownloadHistory,
  getDownloadUrl,
  getPartUploadUrl,
  getPlaybackUrl,
  initiateUpload,
  listBookmarks,
  listContent,
  toggleBookmark,
  updateContent,
  updateWatchProgress,
} from '../controllers/contentController.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requirePasswordChanged);

router.get('/dashboard/summary', getDashboardSummary);
router.get('/bookmarks', listBookmarks);
router.get('/downloads/history', getDownloadHistory);
router.post('/downloads/:historyId/confirm', confirmDownload);

router.post('/uploads/initiate', initiateUpload);
router.get('/uploads/:sessionId/part/:partNumber', getPartUploadUrl);
router.post('/uploads/complete', completeUpload);
router.post('/uploads/:sessionId/abort', abortUpload);

router.get('/', listContent);
router.get('/:id', getContentById);
router.patch('/:id', updateContent);
router.delete('/:id', deleteContent);

router.get('/:id/playback-url', getPlaybackUrl);
router.get('/:id/download-url', getDownloadUrl);
router.post('/:id/bookmark', toggleBookmark);
router.post('/:id/watch-progress', updateWatchProgress);

export default router;
