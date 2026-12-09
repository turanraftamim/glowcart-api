import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { createApp } from '../src/app.js';
export { prismaMock } from './setup.js';

export const app = createApp();

export const tokenFor = (role: Role = 'USER', userId = role === 'ADMIN' ? 'admin-1' : 'user-1') =>
  `Bearer ${jwt.sign({ userId, role }, process.env.JWT_SECRET!, { expiresIn: '1h' })}`;
