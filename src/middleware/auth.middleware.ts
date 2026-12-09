import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env.js';
import type { JwtPayload } from '../types/express.js';
import { AppError } from '../utils/AppError.js';

/** Kept for backward compatibility; `req.user` is now typed globally on Request. */
export type AuthRequest = Request;

/** Verifies the Bearer token and attaches `{ userId, role }` to `req.user`. */
export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) throw AppError.unauthorized('No token provided');

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    req.user = { userId: decoded.userId, role: decoded.role };
  } catch (err) {
    throw AppError.unauthorized(err instanceof jwt.TokenExpiredError ? 'Token expired' : 'Invalid token');
  }
  next();
};

/** Restricts a route to the given roles. Must run after `authenticate`. */
export const authorize =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) throw AppError.forbidden('Forbidden: insufficient permissions');
    next();
  };

export const checkAdmin = authorize('ADMIN');
