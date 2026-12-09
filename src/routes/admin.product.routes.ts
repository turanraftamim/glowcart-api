import { Router } from 'express';
import {
  getAllProductsAdmin,
  getProductByIdAdmin,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkUpdateProducts,
  getProductsByCategory,
  getProductsByBrand,
  getProductsByType,
  getProductsBySubCategory,
  getInventoryStats,
  uploadProductImages,
} from '../controllers/admin.product.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.middleware.js';
import { bulkUpdateSchema, createProductSchema, sortQuery, updateProductSchema } from '../validators/catalog.schemas.js';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

const paged = validate({ query: sortQuery });

router.get('/', paged, getAllProductsAdmin);
router.get('/stats', getInventoryStats);
router.get('/category/:categoryId', paged, getProductsByCategory);
router.get('/brand/:brandId', paged, getProductsByBrand);
router.get('/type/:typeId', paged, getProductsByType);
router.get('/subcategory/:subCategoryId', paged, getProductsBySubCategory);
router.get('/:id', getProductByIdAdmin);

router.post('/upload-images', upload.array('images', 5), uploadProductImages);
router.post('/', validate({ body: createProductSchema }), createProduct);
router.patch('/bulk', validate({ body: bulkUpdateSchema }), bulkUpdateProducts);
router.put('/:id', validate({ body: updateProductSchema }), updateProduct);
router.delete('/:id', deleteProduct);

export default router;
