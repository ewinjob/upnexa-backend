import { Router } from 'express';
import {
  cancelMyOrder,
  createOrder,
  getMyOrderByNumber,
  getMyOrders,
} from '../controllers/order.controller.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';

const router = Router();

router.use(protect, allowRoles('customer'));

router.post('/', createOrder);
router.get('/my', getMyOrders);
router.get('/my/:orderNumber', getMyOrderByNumber);
router.patch('/:id/cancel', cancelMyOrder);

export default router;
