import { Router } from 'express';
import {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getFeaturedProducts,
  getTopSellingProducts,
} from '../controllers/product.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createProductSchema, productListQuery, updateProductSchema } from '../validators/catalog.schemas.js';

const router = Router();
const admin = [authenticate, authorize('ADMIN')];

// Public
router.get('/', validate({ query: productListQuery }), getAllProducts);
router.get('/featured', getFeaturedProducts);
router.get('/top-selling', getTopSellingProducts);
router.get('/:id', getProductById);

// Admin
router.post('/', ...admin, validate({ body: createProductSchema }), createProduct);
router.put('/:id', ...admin, validate({ body: updateProductSchema }), updateProduct);
router.delete('/:id', ...admin, deleteProduct);

export default router;
