import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError.js';
import { formatZodError } from './error.middleware.js';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates and coerces request input with Zod.
 * On success the parsed (typed, defaulted, stripped) values replace the raw ones,
 * so controllers only ever see clean data.
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    for (const key of ['params', 'query', 'body'] as const) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        throw new AppError(400, 'Validation failed', formatZodError(result.error));
      }

      // In Express 5 `req.query` is a getter, so redefine it instead of assigning.
      Object.defineProperty(req, key, { value: result.data, writable: true, configurable: true, enumerable: true });
    }
    next();
  };
