import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { roundMoney, unitPrice } from './pricing.service.js';

const cartInclude = {
  CartItem: {
    orderBy: { id: 'asc' },
    include: {
      Product: {
        include: {
          Category: { select: { id: true, name: true, slug: true } },
          Brand: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

/** Shapes a cart the way the frontend expects it, with computed totals. */
export function toCartResponse(cart: CartWithItems) {
  const items = cart.CartItem.map((item) => ({
    id: item.id,
    quantity: item.quantity,
    productId: item.productId,
    cartId: item.cartId,
    product: {
      ...item.Product,
      imageUrl: item.Product.images[0] ?? null,
      brand: item.Product.Brand,
      category: item.Product.Category,
    },
  }));

  const subtotal = items.reduce((sum, item) => sum + unitPrice(item.product) * item.quantity, 0);

  return {
    id: cart.id,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: roundMoney(subtotal),
  };
}

/** Returns the user's cart, creating an empty one on first access. */
export async function getOrCreateCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId },
    include: cartInclude,
  });
}

export async function loadCart(cartId: string) {
  return prisma.cart.findUniqueOrThrow({ where: { id: cartId }, include: cartInclude });
}
