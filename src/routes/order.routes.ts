import { Router } from 'express';
import {
  createOrder,
  getUserOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
} from '../controllers/order.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createOrderSchema, listOrdersQuery, orderStatusSchema } from '../validators/commerce.schemas.js';

const router = Router();

router.use(authenticate);

// Admin routes are registered BEFORE `/:id`; otherwise `GET /admin/all`
// would be captured by `GET /:id` with id = "admin".
router.get('/admin/all', authorize('ADMIN'), validate({ query: listOrdersQuery }), getAllOrders);
router.put('/admin/:id', authorize('ADMIN'), validate({ body: orderStatusSchema }), updateOrderStatus);

// Customer routes
router.post('/', validate({ body: createOrderSchema }), createOrder);
router.get('/', getUserOrders);
router.get('/:id', getOrderById);
router.put('/:id/cancel', cancelOrder);

export default router;
