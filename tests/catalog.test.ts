import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, prismaMock, tokenFor } from './helpers.js';

describe('GET /api/products', () => {
  it('rejects sorting by arbitrary fields', async () => {
    const res = await request(app).get('/api/products?sortBy=password');
    expect(res.status).toBe(400);
  });

  it('caps page size', async () => {
    const res = await request(app).get('/api/products?limit=5000');
    expect(res.status).toBe(400);
  });

  it('lists products with pagination metadata', async () => {
    prismaMock.product.findMany.mockResolvedValue([{ id: 'p1', images: ['a.jpg'] }] as never);
    prismaMock.product.count.mockResolvedValue(1);

    const res = await request(app).get('/api/products?sortBy=price&order=asc');
    expect(res.status).toBe(200);
    expect(res.body.products[0].imageUrl).toBe('a.jpg');
    expect(res.body.pagination.totalProducts).toBe(1);
    expect(prismaMock.product.findMany.mock.calls[0]![0]).toMatchObject({ orderBy: { price: 'asc' }, take: 12 });
  });
});

describe('cart', () => {
  it('rejects a non-positive quantity', async () => {
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', tokenFor('USER'))
      .send({ productId: 'p1', quantity: 0 });
    expect(res.status).toBe(400);
  });

  it("forbids editing another user's cart item", async () => {
    prismaMock.cartItem.findUnique.mockResolvedValue({
      id: 'ci1', cartId: 'c2', productId: 'p1', quantity: 1, Cart: { userId: 'someone-else' }, Product: { stock: 10 },
    } as never);
    const res = await request(app)
      .put('/api/cart/items/ci1')
      .set('Authorization', tokenFor('USER'))
      .send({ quantity: 2 });
    expect(res.status).toBe(403);
    expect(prismaMock.cartItem.update).not.toHaveBeenCalled();
  });
});

describe('offers', () => {
  it('previews a coupon discount using shared pricing rules', async () => {
    prismaMock.offer.findUnique.mockResolvedValue({
      id: 'o1', name: 'Welcome', code: 'WELCOME10', status: 'ACTIVE',
      startDate: new Date(Date.now() - 1000), endDate: new Date(Date.now() + 100_000),
      usageLimit: 0, usageCount: 0, minPurchase: 500, discountType: 'PERCENTAGE', discountValue: 10, maxDiscount: 300,
    } as never);

    const res = await request(app).post('/api/offers/apply').send({ code: 'welcome10', cartTotal: 5000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ valid: true, discount: 300, finalAmount: 4700 });
  });

  it('rejects creating an offer whose end date is before its start date', async () => {
    const res = await request(app)
      .post('/api/offers')
      .set('Authorization', tokenFor('ADMIN'))
      .send({
        name: 'Bad', code: 'BAD', type: 'COUPON', discountType: 'PERCENTAGE', discountValue: 10,
        startDate: '2026-12-31', endDate: '2026-01-01',
      });
    expect(res.status).toBe(400);
  });
});
