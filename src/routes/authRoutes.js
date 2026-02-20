import express from 'express';
import { login, register, verifyPassword } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/login', login);
router.post('/register', register);

// Use requireAuth instead of the old protectRoute
router.post('/verify-password', requireAuth, verifyPassword); 

export default router;