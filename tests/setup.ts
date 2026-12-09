import { vi, beforeEach } from 'vitest';
import { mockDeep, mockReset, type DeepMockProxy } from 'vitest-mock-extended';
import type { PrismaClient } from '@prisma/client';

// Replace the real Prisma client with a deep mock so route tests run without a database.
vi.mock('../src/lib/prisma.js', () => ({ prisma: mockDeep<PrismaClient>() }));

// Cloudinary storage is never hit in tests.
vi.mock('multer-storage-cloudinary', () => ({ CloudinaryStorage: class {} }));

const { prisma } = await import('../src/lib/prisma.js');
export const prismaMock = prisma as unknown as DeepMockProxy<PrismaClient>;

beforeEach(() => {
  mockReset(prismaMock);
  // Interactive transactions run the callback against the same mock.
  prismaMock.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === 'function' ? (arg as (tx: unknown) => unknown)(prismaMock) : Promise.all(arg as Promise<unknown>[]),
  );
});

// Keep test output clean: controllers log caught errors with console.error.
vi.spyOn(console, 'error').mockImplementation(() => {});
