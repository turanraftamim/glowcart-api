import { Router } from 'express';
import {
  getActiveOffers,
  getAllOffers,
  getOfferById,
  createOffer,
  updateOffer,
  deleteOffer,
  applyOfferCode,
  incrementOfferUsage,
  uploadOfferImage,
} from '../controllers/offer.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.middleware.js';
import { applyOfferSchema, createOfferSchema, updateOfferSchema } from '../validators/commerce.schemas.js';

const router = Router();
const admin = [authenticate, authorize('ADMIN')];

// Public
router.get('/active', getActiveOffers);
router.post('/apply', validate({ body: applyOfferSchema }), applyOfferCode);

// Admin
router.post('/upload-image', ...admin, upload.single('image'), uploadOfferImage);
router.get('/', ...admin, getAllOffers);
router.post('/', ...admin, validate({ body: createOfferSchema }), createOffer);
router.put('/:id', ...admin, validate({ body: updateOfferSchema }), updateOffer);
router.delete('/:id', ...admin, deleteOffer);
router.post('/:id/increment', ...admin, incrementOfferUsage);

// Public offer details (after the static paths above)
router.get('/:id', getOfferById);

export default router;
