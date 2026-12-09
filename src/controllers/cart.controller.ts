import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';
import { getOrCreateCart, loadCart, toCartResponse } from '../services/cart.service.js';

const requireUserId = (req: Request): string => {
  const userId = req.user?.userId;
  if (!userId) throw AppError.unauthorized('User not authenticated');
  return userId;
};

/** Loads a cart item and verifies it belongs to the current user. */
async function findOwnedCartItem(itemId: string, userId: string) {
  const cartItem = await prisma.cartItem.findUnique({
    where: { id: itemId },
    include: { Cart: true, Product: true },
  });
  if (!cartItem) throw AppError.notFound('Cart item not found');
  if (cartItem.Cart.userId !== userId) throw AppError.forbidden('This cart item does not belong to you');
  return cartItem;
}

// GET /api/cart
export const getCart = async (req: Request, res: Response) => {
  const cart = await getOrCreateCart(requireUserId(req));
  res.json(toCartResponse(cart));
};

// POST /api/cart/items
export const addToCart = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { productId, quantity } = req.body as { productId: string; quantity: number };

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw AppError.notFound('Product not found');

  const cart = await getOrCreateCart(userId);
  const existing = cart.CartItem.find((item) => item.productId === productId);
  const newQuantity = (existing?.quantity ?? 0) + quantity;

  if (product.stock < newQuantity) {
    throw AppError.badRequest(`Insufficient stock. Only ${product.stock} items available`);
  }

  if (existing) {
    await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: newQuantity } });
  } else {
    await prisma.cartItem.create({ data: { cartId: cart.id, productId, quantity } });
  }

  res.json(toCartResponse(await loadCart(cart.id)));
};

// PUT /api/cart/items/:itemId
export const updateCartItem = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { itemId } = req.params as Record<string, string>;
  const { quantity } = req.body as { quantity: number };

  const cartItem = await findOwnedCartItem(itemId!, userId);
  if (cartItem.Product.stock < quantity) {
    throw AppError.badRequest(`Insufficient stock. Only ${cartItem.Product.stock} items available`);
  }

  await prisma.cartItem.update({ where: { id: cartItem.id }, data: { quantity } });
  res.json(toCartResponse(await loadCart(cartItem.cartId)));
};

// DELETE /api/cart/items/:itemId
export const removeFromCart = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { itemId } = req.params as Record<string, string>;

  const cartItem = await findOwnedCartItem(itemId!, userId);
  await prisma.cartItem.delete({ where: { id: cartItem.id } });

  res.json(toCartResponse(await loadCart(cartItem.cartId)));
};

// DELETE /api/cart
export const clearCart = async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  res.json({ message: 'Cart cleared successfully' });
};
