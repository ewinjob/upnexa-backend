import { Router } from 'express';
import {
  getAdminDashboard,
  listAdminProducts,
  listOrders,
  listSellers,
  updateOrderStatus,
  updateProductStatus,
  updateSellerStatus,
} from '../controllers/admin.controller.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';

const router = Router();

router.use(protect, allowRoles('admin'));

router.get('/dashboard', getAdminDashboard);

router.get('/products', listAdminProducts);
router.patch('/products/:id/status', updateProductStatus);

router.get('/sellers', listSellers);
router.patch('/sellers/:id/status', updateSellerStatus);

router.get('/orders', listOrders);
router.patch('/orders/:id/status', updateOrderStatus);

export default router;
