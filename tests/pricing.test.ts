import { describe, expect, it } from 'vitest';
import { calculateShipping, evaluateOffer, unitPrice, type OfferLike } from '../src/services/pricing.service.js';

describe('calculateShipping', () => {
  it('charges the inside-Dhaka rate', () => {
    expect(calculateShipping('Dhaka', 500, 1)).toBe(60);
    expect(calculateShipping('North Dhaka', 500, 1)).toBe(60);
  });

  it('charges the outside-Dhaka rate', () => {
    expect(calculateShipping('Chattogram', 500, 1)).toBe(120);
  });

  it('is free above the subtotal threshold or for bulk quantity', () => {
    expect(calculateShipping('Sylhet', 2000, 1)).toBe(0);
    expect(calculateShipping('Sylhet', 100, 20)).toBe(0);
  });
});

describe('unitPrice', () => {
  it('uses the sale price when present', () => {
    expect(unitPrice({ price: 100, salePrice: 80 })).toBe(80);
    expect(unitPrice({ price: 100, salePrice: null })).toBe(100);
  });
});

describe('evaluateOffer', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  const base: OfferLike = {
    status: 'ACTIVE',
    startDate: new Date('2026-01-01'),
    endDate: new Date('2026-12-31'),
    usageLimit: 0,
    usageCount: 0,
    minPurchase: 0,
    discountType: 'PERCENTAGE',
    discountValue: 10,
    maxDiscount: null,
  };

  it('applies a percentage discount', () => {
    expect(evaluateOffer(base, 1000, now)).toEqual({ ok: true, discount: 100 });
  });

  it('caps a percentage discount at maxDiscount', () => {
    expect(evaluateOffer({ ...base, maxDiscount: 50 }, 1000, now)).toEqual({ ok: true, discount: 50 });
  });

  it('never discounts more than the subtotal', () => {
    expect(evaluateOffer({ ...base, discountType: 'FIXED', discountValue: 500 }, 200, now)).toEqual({ ok: true, discount: 200 });
  });

  it.each([
    [{ status: 'INACTIVE' }, 'no longer active'],
    [{ startDate: new Date('2026-07-01') }, 'not started'],
    [{ endDate: new Date('2026-05-01') }, 'expired'],
    [{ usageLimit: 5, usageCount: 5 }, 'usage limit'],
    [{ minPurchase: 2000 }, 'Minimum purchase'],
  ])('rejects %o', (override, reason) => {
    const result = evaluateOffer({ ...base, ...override }, 1000, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain(reason);
  });
});
