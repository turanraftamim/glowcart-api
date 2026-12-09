import { Router } from 'express';
import {
  getAllReviews,
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
  getUserReviews,
} from '../controllers/review.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createReviewSchema, updateReviewSchema } from '../validators/commerce.schemas.js';

const router = Router();

// Public
router.get('/products/:productId', getProductReviews);

// Authenticated
router.get('/user/my-reviews', authenticate, getUserReviews);
router.post('/', authenticate, validate({ body: createReviewSchema }), createReview);
router.put('/:reviewId', authenticate, validate({ body: updateReviewSchema }), updateReview);
router.delete('/:reviewId', authenticate, deleteReview);

// Admin (mounted at /api/admin/reviews)
router.get('/', authenticate, authorize('ADMIN'), getAllReviews);

export default router;
