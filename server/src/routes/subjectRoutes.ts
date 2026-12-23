import { Router } from 'express';
import {
  createChapter,
  createFolder,
  createSubject,
  createTopic,
  deleteFolder,
  getFolderDetails,
  getSubjectDetails,
  listFolders,
  listSubjects,
  updateFolder,
  updateSubject,
} from '../controllers/subjectController.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requirePasswordChanged);

router.get('/', listSubjects);
router.post('/', requireRole('super_admin', 'admin'), createSubject);
router.get('/:id', getSubjectDetails);
router.patch('/:id', requireRole('super_admin', 'admin'), updateSubject);

router.post('/topics', requireRole('super_admin', 'admin'), createTopic);
router.post('/chapters', requireRole('super_admin', 'admin'), createChapter);

router.get('/folders/list', listFolders);
router.post('/folders', createFolder);
router.get('/folders/:id', getFolderDetails);
router.patch('/folders/:id', updateFolder);
router.delete('/folders/:id', deleteFolder);

export default router;
