import { Router } from 'express';
import {
  register,
  login,
  getProfile,
  updateProfile,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  updateUserRole,
} from '../controllers/auth.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  adminUpdateUserSchema,
  listUsersQuery,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  updateRoleSchema,
} from '../validators/auth.schemas.js';

const router = Router();

// Public
router.post('/register', validate({ body: registerSchema }), register);
router.post('/login', validate({ body: loginSchema }), login);

// Authenticated user
router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, validate({ body: updateProfileSchema }), updateProfile);

// Admin
const admin = [authenticate, authorize('ADMIN')];
router.get('/admin/users', ...admin, validate({ query: listUsersQuery }), getAllUsers);
router.get('/admin/users/:id', ...admin, getUserById);
router.put('/admin/users/:id', ...admin, validate({ body: adminUpdateUserSchema }), updateUser);
router.delete('/admin/users/:id', ...admin, deleteUser);
router.put('/admin/users/:id/role', ...admin, validate({ body: updateRoleSchema }), updateUserRole);

export default router;
