import { z } from 'zod';
import { queryBoolean } from './common.js';

const SORTABLE_FIELDS = ['createdAt', 'updatedAt', 'name', 'price', 'salePrice', 'stock'] as const;

/** Public product listing query — sort field is whitelisted to prevent arbitrary orderBy. */
export const productListQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    sortBy: z.enum(SORTABLE_FIELDS).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    featured: queryBoolean.optional(),
    search: z.string().trim().max(100).optional(),
  })
  .loose();

/** Admin product body — core fields are type-checked; name/slug-based relation lookups pass through. */
const productBody = z
  .object({
    name: z.string().trim().min(1).max(200),
    slug: z.string().trim().min(1).max(200),
    description: z.string().max(10_000).nullable().optional(),
    price: z.coerce.number().positive(),
    salePrice: z.coerce.number().positive().nullable().optional(),
    stock: z.coerce.number().int().min(0).optional(),
    images: z.array(z.string().min(1)).max(10).optional(),
    featured: z.boolean().optional(),
  })
  .loose();

export const createProductSchema = productBody.refine(
  (p) => p.salePrice == null || p.salePrice < p.price,
  { message: 'Sale price must be less than regular price', path: ['salePrice'] },
);
export const updateProductSchema = productBody.partial();

export const bulkUpdateSchema = z.object({
  productIds: z.array(z.string().min(1)).min(1).max(500),
  updates: z.record(z.string(), z.unknown()),
});

/** Whitelists sort options on any listing endpoint while letting its own filters pass through. */
export const sortQuery = z
  .object({
    sortBy: z.enum(SORTABLE_FIELDS).optional(),
    order: z.enum(['asc', 'desc']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .loose();
