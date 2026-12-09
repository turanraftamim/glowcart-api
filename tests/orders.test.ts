import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, prismaMock, tokenFor } from './helpers.js';

const address = {
  id: 'addr-1', userId: 'user-1', fullName: 'A', phone: '01700000000',
  address: 'Road 1', city: 'Dhaka', state: 'Dhaka', zipCode: '1207', isDefault: true,
};

const product = (over: Record<string, unknown> = {}) => ({
  id: 'p1', name: 'Face Wash', slug: 'face-wash', description: null, price: 500, salePrice: 400, stock: 10,
  images: [], featured: false, createdAt: new Date(), updatedAt: new Date(),
  categoryId: null, typeId: null, subCategoryId: null, brandId: null, concernId: null,
  ...over,
});

const offer = {
  id: 'o1', code: 'WELCOME10', status: 'ACTIVE', startDate: new Date(Date.now() - 86_400_000),
  endDate: new Date(Date.now() + 86_400_000), usageLimit: 100, usageCount: 0, minPurchase: 0,
  discountType: 'PERCENTAGE', discountValue: 10, maxDiscount: null,
};

const user = tokenFor('USER');

describe('POST /api/orders', () => {
  it('validates the payload', async () => {
    const res = await request(app).post('/api/orders').set('Authorization', user).send({ items: [] });
    expect(res.status).toBe(400);
  });

  it('uses database prices, not client prices, and computes totals', async () => {
    prismaMock.address.findFirst.mockResolvedValue(address);
    prismaMock.product.findMany.mockResolvedValue([product()] as never);
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.create.mockImplementation((async (args: { data: unknown }) => args.data) as never);

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'addr-1', items: [{ productId: 'p1', quantity: 2, price: 1 }] });

    expect(res.status).toBe(201);
    const data = prismaMock.order.create.mock.calls[0]![0].data as Record<string, unknown>;
    expect(data).toMatchObject({ subtotal: 800, shippingCost: 60, discount: 0, total: 860 });
    expect(prismaMock.cartItem.deleteMany).toHaveBeenCalled();
  });

  it('merges duplicate lines for the same product', async () => {
    prismaMock.address.findFirst.mockResolvedValue(address);
    prismaMock.product.findMany.mockResolvedValue([product()] as never);
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.create.mockResolvedValue({} as never);

    await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'addr-1', items: [{ productId: 'p1', quantity: 1 }, { productId: 'p1', quantity: 2 }] });

    expect(prismaMock.product.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.product.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: 'p1', stock: { gte: 3 } },
      data: { stock: { decrement: 3 } },
    });
  });

  it('returns 409 and creates no order when stock runs out (atomic decrement fails)', async () => {
    prismaMock.address.findFirst.mockResolvedValue(address);
    prismaMock.product.findMany.mockResolvedValue([product({ stock: 1 })] as never);
    prismaMock.product.updateMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'addr-1', items: [{ productId: 'p1', quantity: 5 }] });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Insufficient stock/);
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects another user's address", async () => {
    prismaMock.address.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'someone-else', items: [{ productId: 'p1', quantity: 1 }] });
    expect(res.status).toBe(404);
  });

  it('applies a valid coupon server-side and counts its usage', async () => {
    prismaMock.address.findFirst.mockResolvedValue({ ...address, city: 'Khulna' });
    prismaMock.product.findMany.mockResolvedValue([product({ salePrice: null })] as never);
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.offer.findUnique.mockResolvedValue(offer as never);
    prismaMock.offer.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.create.mockResolvedValue({} as never);

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'addr-1', items: [{ productId: 'p1', quantity: 2 }], couponCode: 'welcome10' });

    expect(res.status).toBe(201);
    const data = prismaMock.order.create.mock.calls[0]![0].data as Record<string, unknown>;
    expect(data).toMatchObject({ subtotal: 1000, discount: 100, shippingCost: 120, total: 1020, couponCode: 'WELCOME10' });
    expect(prismaMock.offer.updateMany).toHaveBeenCalled();
  });

  it('rejects an expired coupon', async () => {
    prismaMock.address.findFirst.mockResolvedValue(address);
    prismaMock.product.findMany.mockResolvedValue([product()] as never);
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.offer.findUnique.mockResolvedValue({ ...offer, endDate: new Date(Date.now() - 1000) } as never);

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', user)
      .send({ addressId: 'addr-1', items: [{ productId: 'p1', quantity: 1 }], couponCode: 'WELCOME10' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/);
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });
});

describe('order routes', () => {
  it('routes GET /admin/all to the admin handler (not /:id)', async () => {
    const asUser = await request(app).get('/api/orders/admin/all').set('Authorization', tokenFor('USER'));
    expect(asUser.status).toBe(403);

    prismaMock.order.findMany.mockResolvedValue([]);
    prismaMock.order.count.mockResolvedValue(0);
    const asAdmin = await request(app).get('/api/orders/admin/all').set('Authorization', tokenFor('ADMIN'));
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.pagination.totalOrders).toBe(0);
  });

  it('only cancels pending orders', async () => {
    prismaMock.order.findFirst.mockResolvedValue({ id: 'o1', OrderItem: [] } as never);
    prismaMock.order.updateMany.mockResolvedValue({ count: 0 });
    const res = await request(app).put('/api/orders/o1/cancel').set('Authorization', user);
    expect(res.status).toBe(400);
    expect(prismaMock.product.update).not.toHaveBeenCalled();
  });

  it('restores stock when a pending order is cancelled', async () => {
    prismaMock.order.findFirst.mockResolvedValue({ id: 'o1', OrderItem: [{ productId: 'p1', quantity: 2 }] } as never);
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.findUniqueOrThrow.mockResolvedValue({ id: 'o1', status: 'CANCELLED' } as never);

    const res = await request(app).put('/api/orders/o1/cancel').set('Authorization', user);
    expect(res.status).toBe(200);
    expect(prismaMock.product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stock: { increment: 2 } },
    });
  });

  it('validates admin status updates', async () => {
    const res = await request(app)
      .put('/api/orders/admin/o1')
      .set('Authorization', tokenFor('ADMIN'))
      .send({ status: 'TELEPORTED' });
    expect(res.status).toBe(400);
  });
});
