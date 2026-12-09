import type { Request, Response } from 'express';
import type { Prisma, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';

const publicUser = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  role: true,
} satisfies Prisma.UserSelect;

const signToken = (userId: string, role: Role) =>
  jwt.sign({ userId, role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] });

// A real bcrypt hash used to keep login timing constant when the email doesn't exist,
// so response time can't be used to discover which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('timing-attack-guard', 10);

const requireUserId = (req: Request): string => {
  const userId = req.user?.userId;
  if (!userId) throw AppError.unauthorized();
  return userId;
};

// POST /api/auth/register
export const register = async (req: Request, res: Response) => {
  const { firstName, lastName, email, password, phone } = req.body;

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw AppError.conflict('An account with this email already exists');

  const user = await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      phone,
      password: await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS),
      role: 'USER',
    },
    select: publicUser,
  });

  res.status(201).json({
    message: 'User registered successfully',
    token: signToken(user.id, user.role),
    user,
  });
};

// POST /api/auth/login
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  const isValidPassword = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

  if (!user || !isValidPassword) throw AppError.unauthorized('Invalid email or password');

  const { password: _omit, createdAt: _c, updatedAt: _u, ...safeUser } = user;
  res.json({ message: 'Login successful', token: signToken(user.id, user.role), user: safeUser });
};

// GET /api/auth/profile
export const getProfile = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: requireUserId(req) }, select: publicUser });
  if (!user) throw AppError.notFound('User not found');
  res.json(user);
};

// PUT /api/auth/profile — users can change their name and phone only
export const updateProfile = async (req: Request, res: Response) => {
  const updatedUser = await prisma.user.update({
    where: { id: requireUserId(req) },
    data: req.body,
    select: { ...publicUser, createdAt: true, updatedAt: true },
  });
  res.json(updatedUser);
};

// GET /api/auth/admin/users
export const getAllUsers = async (req: Request, res: Response) => {
  const { page, limit, role, search } = req.query as unknown as {
    page: number;
    limit: number;
    role?: string;
    search?: string;
  };
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = {};
  if (role) where.role = role.toUpperCase() as Role;
  if (search) {
    where.OR = [
      { email: { contains: search, mode: 'insensitive' } },
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        ...publicUser,
        createdAt: true,
        updatedAt: true,
        _count: { select: { Order: true, Address: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  res.json({
    users,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalUsers: total,
      hasMore: skip + users.length < total,
    },
  });
};

// GET /api/auth/admin/users/:id
export const getUserById = async (req: Request, res: Response) => {
  const { id } = req.params as Record<string, string>;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...publicUser,
      createdAt: true,
      updatedAt: true,
      Address: true,
      Order: {
        select: { id: true, orderNumber: true, status: true, total: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
      _count: { select: { Order: true, Address: true, Review: true } },
    },
  });
  if (!user) throw AppError.notFound('User not found');

  res.json({ user });
};

// PUT /api/auth/admin/users/:id
export const updateUser = async (req: Request, res: Response) => {
  const { id } = req.params as Record<string, string>;
  const { email, role } = req.body as { email?: string; role?: Role };

  if (role && role !== 'ADMIN' && id === req.user?.userId) {
    throw AppError.badRequest('You cannot remove your own admin role');
  }

  if (email) {
    const taken = await prisma.user.findFirst({ where: { email, id: { not: id } } });
    if (taken) throw AppError.conflict('Email is already taken');
  }

  const user = await prisma.user.update({
    where: { id },
    data: req.body,
    select: { ...publicUser, updatedAt: true },
  });

  res.json({ message: 'User updated successfully', user });
};

// DELETE /api/auth/admin/users/:id
// Users with order history are kept for accounting; everything else is removed in one transaction.
export const deleteUser = async (req: Request, res: Response) => {
  const { id } = req.params as Record<string, string>;
  if (!id) throw AppError.badRequest('User ID is required');

  if (id === req.user?.userId) throw AppError.badRequest('You cannot delete your own account');

  const user = await prisma.user.findUnique({ where: { id }, include: { _count: { select: { Order: true } } } });
  if (!user) throw AppError.notFound('User not found');
  if (user._count.Order > 0) {
    throw AppError.conflict('This user has orders and cannot be deleted. Consider deactivating instead.');
  }

  await prisma.$transaction([
    prisma.cartItem.deleteMany({ where: { Cart: { userId: id } } }),
    prisma.cart.deleteMany({ where: { userId: id } }),
    prisma.wishlist.deleteMany({ where: { userId: id } }), // wishlist items cascade
    prisma.review.deleteMany({ where: { userId: id } }),
    prisma.address.deleteMany({ where: { userId: id } }),
    prisma.user.delete({ where: { id } }),
  ]);

  res.json({ message: 'User deleted successfully' });
};

// PUT /api/auth/admin/users/:id/role
export const updateUserRole = async (req: Request, res: Response) => {
  const { id } = req.params as Record<string, string>;
  const { role } = req.body as { role: Role };

  if (id === req.user?.userId && role !== 'ADMIN') {
    throw AppError.badRequest('You cannot remove your own admin role');
  }

  const user = await prisma.user.update({
    where: { id },
    data: { role },
    select: { ...publicUser, updatedAt: true },
  });

  res.json({ message: 'User role updated successfully', user });
};
