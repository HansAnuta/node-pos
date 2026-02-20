import express from 'express';
import { createOrder, getOrders } from '../controllers/orderController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// Both Admins and Cashiers can access these (filtered internally via logic)
router.post('/', requireAuth, createOrder);
router.get('/', requireAuth, getOrders);

export default router;