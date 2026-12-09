import type { Request, Response } from 'express';
import type { OrderStatus, Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';
import { calculateShipping, evaluateOffer, roundMoney, unitPrice } from '../services/pricing.service.js';

const requireUserId = (req: Request): string => {
  const userId = req.user?.userId;
  if (!userId) throw AppError.unauthorized('User not authenticated');
  return userId;
};

const generateOrderNumber = () => `ORD-${Date.now()}-${randomInt(1000, 9999)}`;

const userSummary = { select: { id: true, email: true, firstName: true, lastName: true, phone: true } } as const;

interface CreateOrderBody {
  addressId: string;
  items: Array<{ productId: string; quantity: number }>;
  couponCode?: string;
}

/**
 * POST /api/orders
 *
 * Everything runs in one database transaction:
 *  - prices are read from the database (never trusted from the client),
 *  - stock is decremented with a conditional update so two concurrent
 *    checkouts can never oversell the same item,
 *  - an optional coupon is validated and its usage counted atomically,
 *  - the user's cart is cleared only if the order succeeds.
 */
export const createOrder = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { addressId, items, couponCode } = req.body as CreateOrderBody;

  // Merge duplicate lines for the same product
  const quantities = new Map<string, number>();
  for (const item of items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);

  const order = await prisma.$transaction(async (tx) => {
    const address = await tx.address.findFirst({ where: { id: addressId, userId } });
    if (!address) throw AppError.notFound('Address not found');

    const products = await tx.product.findMany({ where: { id: { in: [...quantities.keys()] } } });
    const byId = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    let totalQuantity = 0;
    const orderItems: Array<{ productId: string; quantity: number; price: number }> = [];

    for (const [productId, quantity] of quantities) {
      const product = byId.get(productId);
      if (!product) throw AppError.notFound(`Product ${productId} not found`);

      // Atomic "decrement only if enough stock" — prevents overselling under concurrency.
      const { count } = await tx.product.updateMany({
        where: { id: productId, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (count === 0) {
        throw AppError.conflict(`Insufficient stock for ${product.name}. Only ${product.stock} available`);
      }

      const price = unitPrice(product);
      subtotal += price * quantity;
      totalQuantity += quantity;
      orderItems.push({ productId, quantity, price });
    }

    subtotal = roundMoney(subtotal);

    let discount = 0;
    let appliedCode: string | null = null;
    if (couponCode) {
      const code = couponCode.toUpperCase();
      const offer = await tx.offer.findUnique({ where: { code } });
      if (!offer) throw AppError.badRequest('Invalid offer code');

      const check = evaluateOffer(offer, subtotal);
      if (!check.ok) throw AppError.badRequest(check.reason);

      // Count usage atomically and respect the limit even under concurrent checkouts.
      const { count } = await tx.offer.updateMany({
        where: offer.usageLimit > 0 ? { id: offer.id, usageCount: { lt: offer.usageLimit } } : { id: offer.id },
        data: { usageCount: { increment: 1 } },
      });
      if (count === 0) throw AppError.badRequest('This offer has reached its usage limit');

      discount = check.discount;
      appliedCode = code;
    }

    const shippingCost = calculateShipping(address.city, subtotal, totalQuantity);
    const total = roundMoney(subtotal - discount + shippingCost);

    const created = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        userId,
        addressId,
        subtotal,
        discount,
        shippingCost,
        couponCode: appliedCode,
        total,
        status: 'PENDING',
        OrderItem: { create: orderItems },
      },
      include: { OrderItem: { include: { Product: true } }, Address: true },
    });

    await tx.cartItem.deleteMany({ where: { Cart: { userId } } });

    return created;
  });

  res.status(201).json(order);
};

// GET /api/orders
export const getUserOrders = async (req: Request, res: Response) => {
  const userId = requireUserId(req);

  const orders = await prisma.order.findMany({
    where: { userId },
    include: {
      OrderItem: {
        include: {
          Product: { select: { id: true, name: true, slug: true, images: true, price: true, salePrice: true } },
        },
      },
      Address: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ orders });
};

// GET /api/orders/:id
export const getOrderById = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { id } = req.params as Record<string, string>;

  const order = await prisma.order.findFirst({
    where: { id, userId },
    include: {
      OrderItem: { include: { Product: { include: { Category: true, Brand: true } } } },
      Address: true,
      User: userSummary,
    },
  });
  if (!order) throw AppError.notFound('Order not found');

  res.json(order);
};

// PUT /api/orders/:id/cancel — only PENDING orders; stock is restored in the same transaction.
export const cancelOrder = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { id } = req.params as Record<string, string>;

  const updatedOrder = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id, userId }, include: { OrderItem: true } });
    if (!order) throw AppError.notFound('Order not found');

    // Conditional update guards against a double-cancel race restoring stock twice.
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    if (count === 0) throw AppError.badRequest('Only pending orders can be cancelled');

    for (const item of order.OrderItem) {
      await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
    }

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { OrderItem: { include: { Product: true } }, Address: true },
    });
  });

  res.json(updatedOrder);
};

// GET /api/orders/admin/all
export const getAllOrders = async (req: Request, res: Response) => {
  const { status, page, limit } = req.query as unknown as { status?: OrderStatus; page: number; limit: number };
  const skip = (page - 1) * limit;
  const where: Prisma.OrderWhereInput = status ? { status } : {};

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        OrderItem: { include: { Product: { select: { id: true, name: true, slug: true, images: true } } } },
        Address: true,
        User: userSummary,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  res.json({
    orders,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalOrders: total,
      hasMore: skip + orders.length < total,
    },
  });
};

// PUT /api/orders/admin/:id
export const updateOrderStatus = async (req: Request, res: Response) => {
  const { id } = req.params as Record<string, string>;
  const { status } = req.body as { status: OrderStatus };

  const updatedOrder = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id }, include: { OrderItem: true } });
    if (!order) throw AppError.notFound('Order not found');

    if (order.status === 'CANCELLED' && status !== 'CANCELLED') {
      throw AppError.badRequest('A cancelled order cannot be reopened');
    }

    // Admin cancelling an active order puts the stock back.
    if (status === 'CANCELLED' && order.status !== 'CANCELLED') {
      for (const item of order.OrderItem) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
      }
    }

    return tx.order.update({
      where: { id: order.id },
      data: { status },
      include: { OrderItem: { include: { Product: true } }, Address: true, User: userSummary },
    });
  });

  res.json({ message: 'Order status updated successfully', order: updatedOrder });
};
