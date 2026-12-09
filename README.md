# GlowCart API

[![CI](https://github.com/turanraftamim/glowcart-api/actions/workflows/ci.yml/badge.svg)](https://github.com/turanraftamim/glowcart-api/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

Production-style REST API for a **beauty & cosmetics e-commerce store**: product catalog with a three-level category hierarchy, cart, wishlist, checkout with coupons, reviews, and an admin dashboard with sales analytics.

Built with **Express 5 · TypeScript · Prisma · PostgreSQL**, with Zod validation, JWT auth, Swagger docs, Docker and a tested CI pipeline.

> I designed and built this backend as the backend developer on a three-person e-commerce project, then reworked it into this standalone, documented and tested service.

---

## Highlights

- **Transactional checkout.** Orders are created in a single database transaction. Prices are read from the database, never from the client. Stock is decremented with a conditional update (`stock >= qty`), so concurrent checkouts **cannot oversell**. Coupon usage limits are enforced atomically too.
- **Server-side coupons.** Discount rules live in one pure, unit-tested module (`pricing.service.ts`). The cart preview and the real order share the same rules.
- **Three-level catalog.** Category → Type → SubCategory. Admins pick a subcategory and the rest of the hierarchy is filled in automatically. Relations can be referenced by id, name or slug.
- **Validation everywhere.** Every write endpoint and every listing query is validated with Zod. Sort fields are whitelisted and page sizes are capped.
- **Security.** Helmet headers, a CORS allow-list, per-IP rate limiting (stricter on login and register), bcrypt hashing, constant-time login responses, a small JSON body limit, and no internal error details in production responses.
- **Consistent errors.** One central handler maps validation, Prisma, Multer and auth errors to clean JSON with the right HTTP status.
- **Admin analytics.** Revenue trends, top products, sales by category, customer growth and inventory stats.
- **Developer experience.** Interactive Swagger UI, `docker compose up`, a demo seed, 50+ automated tests and GitHub Actions CI. CI checks that migrations match the schema.

## Tech stack

| Layer | Choice |
| --- | --- |
| Runtime / framework | Node.js 20+, Express 5 |
| Language | TypeScript (strict) |
| Database / ORM | PostgreSQL 16, Prisma 5 |
| Validation | Zod |
| Auth | JWT (Bearer), bcrypt |
| Media | Cloudinary (via Multer) |
| Docs | OpenAPI 3 + Swagger UI |
| Testing | Vitest, Supertest, vitest-mock-extended |
| Ops | Docker, docker-compose, GitHub Actions |

## Quick start

### Option A: Docker (recommended)

```bash
docker compose up --build
docker compose exec api npm run prisma:seed   # optional demo data
```

- API: http://localhost:5000
- Swagger docs: http://localhost:5000/api/docs

### Option B: Local Node

```bash
cp .env.example .env          # then set DATABASE_URL and JWT_SECRET
npm install
npm run prisma:migrate:deploy
npm run prisma:seed           # optional demo data
npm run dev
```

**Demo accounts** (after seeding):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@glowcart.dev` | `Admin1234` |
| Customer | `customer@glowcart.dev` | `Customer1234` |

Coupon `WELCOME10` gives 10% off orders of ৳500 or more, capped at ৳300.

## Try it

```bash
# Log in
TOKEN=$(curl -s localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"customer@glowcart.dev","password":"Customer1234"}' | jq -r .token)

# Browse the catalog
curl "localhost:5000/api/products?sortBy=price&order=asc&limit=5"

# Add to cart, add an address, then check out with a coupon
curl -X POST localhost:5000/api/cart/items -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"productId":"<id>","quantity":2}'
curl -X POST localhost:5000/api/orders -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"addressId":"<id>","items":[{"productId":"<id>","quantity":2}],"couponCode":"WELCOME10"}'
```

You can also open **/api/docs**, click **Authorize**, paste the token and call any endpoint from the browser.

## API overview

| Area | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/register` · `POST /api/auth/login` · `GET/PUT /api/auth/profile` |
| Catalog | `/api/products` (filters, search, sort, pagination) · `/featured` · `/top-selling` · `/api/categories` · `/api/types` · `/api/subcategories` · `/api/brands` · `/api/concerns` |
| Shopping | `/api/cart` · `/api/wishlist` · `/api/addresses` |
| Orders | `POST /api/orders` · `GET /api/orders` · `PUT /api/orders/:id/cancel` |
| Reviews | `/api/reviews` (one review per user per product, rating stats) |
| Offers | `GET /api/offers/active` · `POST /api/offers/apply` |
| Admin | users, products (bulk update, image upload), orders, offers, reviews, analytics, store settings |

All ~80 endpoints are documented in Swagger at `/api/docs`. The raw spec is at `/api/docs.json` and can be imported into Postman.

## Project structure

```
src/
├── app.ts                 # Express app factory (middleware, routes, docs)
├── server.ts              # HTTP server + graceful shutdown
├── config/                # Env validation (Zod), Cloudinary
├── routes/                # Route definitions + per-route validation
├── controllers/           # Request handlers
├── services/              # Business rules (pricing, cart shaping)
├── validators/            # Zod schemas
├── middleware/            # Auth, validation, uploads, error handling
├── docs/openapi.ts        # OpenAPI spec
└── utils/AppError.ts      # Typed HTTP errors
prisma/
├── schema.prisma
├── migrations/
└── seed.ts                # Demo store data
tests/                     # Vitest + Supertest
```

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with hot reload |
| `npm run build` / `npm start` | Compile to `dist/` and run |
| `npm test` | Run the test suite |
| `npm run test:coverage` | Run tests with a coverage report |
| `npm run typecheck` | Type-check source and tests |
| `npm run prisma:migrate` | Create or apply a dev migration |
| `npm run prisma:seed` | Load demo data |

## Testing

Route tests run the real Express app in-process with Supertest against a mocked Prisma client, so the suite needs no database and runs in a few seconds. The tests cover:

- auth flows, token expiry and tampering, and role checks
- checkout math, stock races, coupon rules and cancellation restocking
- input validation, CORS, security headers and error shaping

CI also starts a real PostgreSQL instance, applies every migration to an empty database, and fails if `schema.prisma` has drifted from the migrations.

## License

MIT
