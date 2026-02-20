import express from 'express';
import { getSettings, saveSettings } from '../controllers/settingsController.js';
import { requireAuth, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', requireAuth, getSettings);
router.post('/', requireAuth, requireAdmin, saveSettings); // Only Admin can save

export default router;