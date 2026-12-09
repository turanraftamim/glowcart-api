import { z } from 'zod';
import { phone } from './common.js';

/* ---------- Addresses ---------- */
const addressFields = {
  fullName: z.string().trim().min(1).max(100),
  phone,
  address: z.string().trim().min(1).max(255),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80),
  zipCode: z.string().trim().min(1).max(20),
  isDefault: z.boolean().optional(),
};
export const createAddressSchema = z.object(addressFields);
export const updateAddressSchema = z.object(addressFields).partial();

/* ---------- Cart ---------- */
export const addToCartSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(100).default(1),
});
export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(100),
});

/* ---------- Orders ---------- */
export const createOrderSchema = z.object({
  addressId: z.string().min(1),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(100),
      }),
    )
    .min(1, 'Order must contain at least one item')
    .max(50),
  couponCode: z.string().trim().min(1).max(50).optional(),
});

export const orderStatusSchema = z.object({
  status: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
});

export const listOrdersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).optional(),
});

/* ---------- Reviews ---------- */
export const createReviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});
export const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

/* ---------- Wishlist ---------- */
export const addToWishlistSchema = z.object({ productId: z.string().min(1) });

/* ---------- Offers ---------- */
export const applyOfferSchema = z.object({
  code: z.string().trim().min(1).max(50),
  cartTotal: z.coerce.number().min(0),
});

const offerBase = z
  .object({
    name: z.string().trim().min(1).max(120),
    code: z.string().trim().min(1).max(50).transform((c) => c.toUpperCase()),
    type: z.string().min(1),
    discountType: z.string().trim().toUpperCase().min(1), // PERCENTAGE or a fixed amount type
    discountValue: z.coerce.number().positive(),
    minPurchase: z.coerce.number().min(0).optional(),
    maxDiscount: z.coerce.number().positive().nullable().optional(),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    usageLimit: z.coerce.number().int().min(0).optional(),
    status: z.string().trim().toUpperCase().optional(),
    productIds: z.array(z.string().min(1)).optional(),
  })
  .loose(); // display/styling fields (colors, link, imageUrl, ...) pass through

export const createOfferSchema = offerBase
  .refine((o) => o.endDate > o.startDate, { message: 'endDate must be after startDate', path: ['endDate'] })
  .refine((o) => o.discountType !== 'PERCENTAGE' || o.discountValue <= 100, {
    message: 'Percentage discount cannot exceed 100',
    path: ['discountValue'],
  });

export const updateOfferSchema = offerBase.partial();
