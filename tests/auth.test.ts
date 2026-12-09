import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { app, prismaMock, tokenFor } from './helpers.js';

const user = {
  id: 'user-1',
  email: 'ayesha@example.com',
  firstName: 'Ayesha',
  lastName: 'Rahman',
  phone: null,
  role: 'USER' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('POST /api/auth/register', () => {
  it('validates input', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    const paths = res.body.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['firstName', 'email', 'password']));
  });

  it('rejects a duplicate email with 409', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...user, password: 'x' });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Ayesha', email: 'ayesha@example.com', password: 'secret123' });
    expect(res.status).toBe(409);
  });

  it('creates the user, hashes the password and returns a token', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue(user as never);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Ayesha', email: '  AYESHA@example.com ', password: 'secret123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).not.toHaveProperty('password');

    const data = prismaMock.user.create.mock.calls[0]![0].data;
    expect(data.email).toBe('ayesha@example.com'); // trimmed + lower-cased
    expect(data.role).toBe('USER');
    expect(await bcrypt.compare('secret123', data.password)).toBe(true);
  });

  it('ignores attempts to self-assign the ADMIN role', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue(user as never);
    await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Eve', email: 'eve@example.com', password: 'secret123', role: 'ADMIN' });
    expect(prismaMock.user.create.mock.calls[0]![0].data.role).toBe('USER');
  });
});

describe('POST /api/auth/login', () => {
  it('returns 401 for an unknown email', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    const res = await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'whatever1' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('returns 401 for a wrong password', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...user, password: await bcrypt.hash('right-pass1', 4) });
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'wrong-pass1' });
    expect(res.status).toBe(401);
  });

  it('returns a signed token without the password hash', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...user, password: await bcrypt.hash('right-pass1', 4) });
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'right-pass1' });

    expect(res.status).toBe(200);
    expect(res.body.user).not.toHaveProperty('password');
    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET!) as { userId: string; role: string };
    expect(payload).toMatchObject({ userId: 'user-1', role: 'USER' });
  });
});

describe('authentication & authorization', () => {
  it('requires a token for protected routes', async () => {
    const res = await request(app).get('/api/auth/profile');
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const res = await request(app).get('/api/auth/profile').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({ userId: 'u', role: 'USER' }, process.env.JWT_SECRET!, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Token expired');
  });

  it('forbids customers from admin routes', async () => {
    const res = await request(app).get('/api/auth/admin/users').set('Authorization', tokenFor('USER'));
    expect(res.status).toBe(403);
  });

  it('lets admins list users with validated pagination', async () => {
    prismaMock.user.findMany.mockResolvedValue([]);
    prismaMock.user.count.mockResolvedValue(0);
    const res = await request(app).get('/api/auth/admin/users?limit=1000').set('Authorization', tokenFor('ADMIN'));
    expect(res.status).toBe(400); // limit capped at 100

    const ok = await request(app).get('/api/auth/admin/users?page=2&limit=5').set('Authorization', tokenFor('ADMIN'));
    expect(ok.status).toBe(200);
    expect(prismaMock.user.findMany.mock.calls[0]![0]).toMatchObject({ skip: 5, take: 5 });
  });

  it('prevents an admin from deleting their own account', async () => {
    const res = await request(app).delete('/api/auth/admin/users/admin-1').set('Authorization', tokenFor('ADMIN'));
    expect(res.status).toBe(400);
  });

  it('refuses to delete a user who has orders', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...user, password: 'x', _count: { Order: 3 } } as never);
    const res = await request(app).delete('/api/auth/admin/users/user-1').set('Authorization', tokenFor('ADMIN'));
    expect(res.status).toBe(409);
  });
});

describe('PUT /api/auth/profile', () => {
  it('does not allow changing role or email through the profile endpoint', async () => {
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', tokenFor('USER'))
      .send({ firstName: 'New', role: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
