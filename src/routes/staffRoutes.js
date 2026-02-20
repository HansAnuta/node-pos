import express from 'express';
import { getStaff, createStaff, deleteStaff } from '../controllers/staffController.js';
import { requireAuth, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// All staff routes require the user to be logged in AND be an Admin
router.use(requireAuth, requireAdmin);

router.get('/', getStaff);
router.post('/', createStaff);
router.delete('/:id', deleteStaff);

export default router;