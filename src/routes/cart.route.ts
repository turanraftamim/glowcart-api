import { Router } from 'express';
import { getCart, addToCart, updateCartItem, removeFromCart, clearCart } from '../controllers/cart.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { addToCartSchema, updateCartItemSchema } from '../validators/commerce.schemas.js';

const router = Router();

router.use(authenticate);

router.get('/', getCart);
router.post('/items', validate({ body: addToCartSchema }), addToCart);
router.put('/items/:itemId', validate({ body: updateCartItemSchema }), updateCartItem);
router.delete('/items/:itemId', removeFromCart);
router.delete('/', clearCart);

export default router;
