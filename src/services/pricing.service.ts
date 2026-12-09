/**
 * Pure pricing rules, kept free of Express/Prisma so they are easy to unit test
 * and are the single source of truth for both cart previews and order creation.
 */

export const SHIPPING_RULES = {
  insideDhaka: 60,
  outsideDhaka: 120,
  freeShippingMinSubtotal: 2000,
  freeShippingMinQuantity: 20,
} as const;

export const roundMoney = (n: number) => Math.round(n * 100) / 100;

export function unitPrice(product: { price: number; salePrice: number | null }): number {
  return product.salePrice != null && product.salePrice > 0 ? product.salePrice : product.price;
}

export function calculateShipping(city: string, subtotal: number, totalQuantity: number): number {
  const isFree =
    subtotal >= SHIPPING_RULES.freeShippingMinSubtotal || totalQuantity >= SHIPPING_RULES.freeShippingMinQuantity;
  if (isFree) return 0;
  return city.toLowerCase().includes('dhaka') ? SHIPPING_RULES.insideDhaka : SHIPPING_RULES.outsideDhaka;
}

export interface OfferLike {
  status: string;
  startDate: Date;
  endDate: Date;
  usageLimit: number;
  usageCount: number;
  minPurchase: number;
  discountType: string;
  discountValue: number;
  maxDiscount: number | null;
}

export type OfferCheck = { ok: true; discount: number } | { ok: false; reason: string };

/** Validates an offer against a cart subtotal and returns the discount it grants. */
export function evaluateOffer(offer: OfferLike, subtotal: number, now = new Date()): OfferCheck {
  if (offer.status !== 'ACTIVE') return { ok: false, reason: 'This offer is no longer active' };
  if (offer.startDate > now) return { ok: false, reason: 'This offer has not started yet' };
  if (offer.endDate < now) return { ok: false, reason: 'This offer has expired' };
  if (offer.usageLimit > 0 && offer.usageCount >= offer.usageLimit) {
    return { ok: false, reason: 'This offer has reached its usage limit' };
  }
  if (subtotal < offer.minPurchase) {
    return { ok: false, reason: `Minimum purchase of ৳${offer.minPurchase} required for this offer` };
  }

  let discount =
    offer.discountType === 'PERCENTAGE' ? (subtotal * offer.discountValue) / 100 : offer.discountValue;
  if (offer.maxDiscount != null && discount > offer.maxDiscount) discount = offer.maxDiscount;

  // A discount can never exceed what the customer is paying for products.
  return { ok: true, discount: roundMoney(Math.min(discount, subtotal)) };
}
