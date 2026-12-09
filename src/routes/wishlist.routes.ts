import { Router } from 'express';
import { getWishlist, addToWishlist, removeFromWishlist, clearWishlist } from '../controllers/wishlist.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { addToWishlistSchema } from '../validators/commerce.schemas.js';

const router = Router();

router.use(authenticate);

router.get('/', getWishlist);
router.post('/items', validate({ body: addToWishlistSchema }), addToWishlist);
router.delete('/items/:productId', removeFromWishlist);
router.delete('/', clearWishlist);

export default router;
