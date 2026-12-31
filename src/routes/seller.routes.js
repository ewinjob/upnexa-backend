import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  getSellerDashboard,
  getSellerOrders,
  getSellerProduct,
  listSellerProducts,
  updateProduct,
} from '../controllers/seller.controller.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.use(protect, allowRoles('seller'));

router.get('/dashboard', getSellerDashboard);
router.get('/orders', getSellerOrders);

router
  .route('/products')
  .get(listSellerProducts)
  .post(upload.single('image'), createProduct);

router
  .route('/products/:id')
  .get(getSellerProduct)
  .put(upload.single('image'), updateProduct)
  .delete(deleteProduct);

export default router;
