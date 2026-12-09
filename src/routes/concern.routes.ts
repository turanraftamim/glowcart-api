import { Router } from 'express';
import {
  getAllConcerns,
  getConcernById,
  searchByConcern,
} from '../controllers/concern.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { sortQuery } from '../validators/catalog.schemas.js';

const router = Router();

// Public routes
router.get('/', getAllConcerns);
router.get('/search', validate({ query: sortQuery }), searchByConcern);
router.get('/:id', getConcernById);

export default router;
