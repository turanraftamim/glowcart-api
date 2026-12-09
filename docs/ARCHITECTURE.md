# Architecture notes

## Request lifecycle

```
request
  → helmet / CORS / body parser / rate limit
  → router
      → authenticate (JWT) → authorize(role)
      → validate({ body, query, params })   # Zod: parse, coerce, strip
      → controller                          # throws AppError on failure
  → errorHandler                            # single place that shapes error JSON
```

Express 5 forwards rejected promises from async handlers to the error middleware. Controllers can therefore `throw AppError.notFound(...)` instead of building error responses by hand.

### Error format

```json
{ "error": "Validation failed", "details": [{ "path": "items.0.quantity", "message": "Too small: expected number to be >=1" }] }
```

| Source | Status |
| --- | --- |
| `AppError` | its own status |
| Zod validation | 400 |
| Prisma `P2002` (unique) | 409 |
| Prisma `P2003` (foreign key) | 409 |
| Prisma `P2025` (not found) | 404 |
| Multer (file too big or wrong type) | 400 |
| Malformed JSON | 400 |
| Body too large | 413 |
| Blocked CORS origin | 403 |
| Anything else | 500 (message hidden in production) |

## Catalog hierarchy

```
Category ──< Type ──< SubCategory
   │           │          │
   └───────────┴──────────┴──< Product >── Brand
                                  └──── Concern (e.g. Acne, Dry Skin)
```

When an admin creates a product with only a `subCategoryId`, `subCategoryName` or `subCategorySlug`, the API resolves the parent Type and Category and stores all three ids. This keeps filtering at any level a simple indexed lookup. Brand and category can also be referenced by name or slug, which makes bulk imports easier.

## Checkout (`POST /api/orders`)

Everything below runs inside one `prisma.$transaction`:

1. Check that the address belongs to the user.
2. Merge duplicate line items.
3. For each product, run `UPDATE … SET stock = stock - q WHERE id = ? AND stock >= q`. If no row is updated, the transaction aborts with **409**. Two buyers racing for the last unit therefore can't both succeed.
4. Read prices from the database (`salePrice` when set).
5. If a coupon is given, validate it with `evaluateOffer` and increment `usageCount` with a guarded update (`usageCount < usageLimit`).
6. Compute shipping: ৳60 inside Dhaka, ৳120 outside, free from ৳2,000 or 20 items.
7. Store `subtotal`, `discount`, `shippingCost`, `couponCode` and `total` on the order.
8. Clear the user's cart.

Cancelling an order uses a conditional status update (`WHERE status = 'PENDING'`). A double-click can therefore never restock items twice. Stock is restored in the same transaction.

## Auth

- Tokens are JWTs carrying `{ userId, role }`. The lifetime is set with `JWT_EXPIRES_IN`.
- Login takes the same time whether or not the email exists, because bcrypt always compares against a hash. This prevents discovering which emails are registered.
- Registration always creates a `USER`. Roles can only be changed by an admin, and admins can't demote or delete themselves.
- Users with order history can't be deleted, so financial records stay intact.

## Migrations

The original project used `prisma db push` for some schema changes, which left the migration history incomplete. The migration `20261209120000_sync_schema_and_order_pricing` closes that gap. CI checks the history on every push by applying all migrations to an empty PostgreSQL database and running `prisma migrate diff --exit-code` against `schema.prisma`.
