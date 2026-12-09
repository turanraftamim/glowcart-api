import { Router } from 'express';
import {
  getUserAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  deleteAddress,
} from '../controllers/address.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createAddressSchema, updateAddressSchema } from '../validators/commerce.schemas.js';

const router = Router();

router.use(authenticate);

router.get('/', getUserAddresses);
router.get('/:id', getAddressById);
router.post('/', validate({ body: createAddressSchema }), createAddress);
router.put('/:id', validate({ body: updateAddressSchema }), updateAddress);
router.delete('/:id', deleteAddress);

export default router;
