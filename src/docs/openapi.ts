/**
 * OpenAPI 3.0 description of the GlowCart API, served at /api/docs (Swagger UI)
 * and /api/docs.json (raw spec, importable into Postman/Insomnia).
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Access = 'public' | 'user' | 'admin';

interface Op {
  summary: string;
  tag: string;
  access?: Access;
  body?: string; // component schema name
  params?: string[]; // path params
  query?: Array<{ name: string; schema: Record<string, unknown>; description?: string }>;
  ok?: number;
  multipart?: string; // multipart field name for uploads
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

function operation(op: Op) {
  const access = op.access ?? 'public';
  const responses: Record<string, unknown> = {
    [op.ok ?? 200]: { description: 'Success' },
    400: { description: 'Validation failed', content: { 'application/json': { schema: ref('Error') } } },
  };
  if (access !== 'public') responses[401] = { description: 'Missing or invalid token' };
  if (access === 'admin') responses[403] = { description: 'Admin role required' };
  if (op.params?.length) responses[404] = { description: 'Not found' };

  return {
    tags: [op.tag],
    summary: op.summary + (access === 'admin' ? ' (admin)' : ''),
    ...(access !== 'public' ? { security: [{ bearerAuth: [] }] } : {}),
    parameters: [
      ...(op.params ?? []).map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } })),
      ...(op.query ?? []).map((q) => ({ in: 'query', ...q })),
    ],
    ...(op.body
      ? { requestBody: { required: true, content: { 'application/json': { schema: ref(op.body) } } } }
      : {}),
    ...(op.multipart
      ? {
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  properties: { [op.multipart]: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        }
      : {}),
    responses,
  };
}

const pageQuery = [
  { name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
];

const routes: Array<[string, Method, Op]> = [
  // Auth & users
  ['/api/auth/register', 'post', { tag: 'Auth', summary: 'Register a new customer', body: 'RegisterInput', ok: 201 }],
  ['/api/auth/login', 'post', { tag: 'Auth', summary: 'Log in and receive a JWT', body: 'LoginInput' }],
  ['/api/auth/profile', 'get', { tag: 'Auth', summary: 'Get my profile', access: 'user' }],
  ['/api/auth/profile', 'put', { tag: 'Auth', summary: 'Update my profile', access: 'user', body: 'ProfileInput' }],
  ['/api/auth/admin/users', 'get', {
    tag: 'Users', summary: 'List users', access: 'admin',
    query: [...pageQuery, { name: 'role', schema: { type: 'string', enum: ['USER', 'ADMIN'] } }, { name: 'search', schema: { type: 'string' } }],
  }],
  ['/api/auth/admin/users/{id}', 'get', { tag: 'Users', summary: 'Get user with orders', access: 'admin', params: ['id'] }],
  ['/api/auth/admin/users/{id}', 'put', { tag: 'Users', summary: 'Update user', access: 'admin', params: ['id'], body: 'AdminUserInput' }],
  ['/api/auth/admin/users/{id}', 'delete', { tag: 'Users', summary: 'Delete user without orders', access: 'admin', params: ['id'] }],
  ['/api/auth/admin/users/{id}/role', 'put', { tag: 'Users', summary: 'Change user role', access: 'admin', params: ['id'], body: 'RoleInput' }],

  // Catalog
  ['/api/products', 'get', {
    tag: 'Products', summary: 'Browse products with filters, search, sorting and pagination',
    query: [
      ...pageQuery,
      { name: 'search', schema: { type: 'string' } },
      { name: 'categoryId', schema: { type: 'string' } },
      { name: 'typeId', schema: { type: 'string' } },
      { name: 'subCategoryId', schema: { type: 'string' } },
      { name: 'brandId', schema: { type: 'string' } },
      { name: 'minPrice', schema: { type: 'number' } },
      { name: 'maxPrice', schema: { type: 'number' } },
      { name: 'featured', schema: { type: 'boolean' } },
      { name: 'sortBy', schema: { type: 'string', enum: ['createdAt', 'updatedAt', 'name', 'price', 'salePrice', 'stock'] } },
      { name: 'order', schema: { type: 'string', enum: ['asc', 'desc'] } },
    ],
  }],
  ['/api/products/featured', 'get', { tag: 'Products', summary: 'Featured products' }],
  ['/api/products/top-selling', 'get', { tag: 'Products', summary: 'Best sellers ranked by units sold' }],
  ['/api/products/{id}', 'get', { tag: 'Products', summary: 'Product details with rating summary', params: ['id'] }],
  ['/api/categories', 'get', { tag: 'Catalog', summary: 'List categories with their types and subcategories' }],
  ['/api/categories/{id}', 'get', { tag: 'Catalog', summary: 'Get category', params: ['id'] }],
  ['/api/categories', 'post', { tag: 'Catalog', summary: 'Create category', access: 'admin', body: 'CategoryInput', ok: 201 }],
  ['/api/categories/{id}', 'put', { tag: 'Catalog', summary: 'Update category', access: 'admin', params: ['id'], body: 'CategoryInput' }],
  ['/api/categories/{id}', 'delete', { tag: 'Catalog', summary: 'Delete category', access: 'admin', params: ['id'] }],
  ['/api/categories/upload-images', 'post', { tag: 'Catalog', summary: 'Upload category images', access: 'admin', multipart: 'image' }],
  ['/api/types', 'get', { tag: 'Catalog', summary: 'List product types' }],
  ['/api/types/{id}', 'get', { tag: 'Catalog', summary: 'Get type', params: ['id'] }],
  ['/api/types/category/{categoryId}', 'get', { tag: 'Catalog', summary: 'Types in a category', params: ['categoryId'] }],
  ['/api/subcategories', 'get', { tag: 'Catalog', summary: 'List subcategories' }],
  ['/api/subcategories/{id}', 'get', { tag: 'Catalog', summary: 'Get subcategory', params: ['id'] }],
  ['/api/subcategories/type/{typeId}', 'get', { tag: 'Catalog', summary: 'Subcategories of a type', params: ['typeId'] }],
  ['/api/brands', 'get', { tag: 'Catalog', summary: 'List brands' }],
  ['/api/brands/{id}', 'get', { tag: 'Catalog', summary: 'Get brand', params: ['id'] }],
  ['/api/brands/slug/{slug}', 'get', { tag: 'Catalog', summary: 'Get brand by slug', params: ['slug'] }],
  ['/api/brands', 'post', { tag: 'Catalog', summary: 'Create brand', access: 'admin', body: 'BrandInput', ok: 201 }],
  ['/api/brands/{id}', 'put', { tag: 'Catalog', summary: 'Update brand', access: 'admin', params: ['id'], body: 'BrandInput' }],
  ['/api/brands/{id}', 'delete', { tag: 'Catalog', summary: 'Delete brand', access: 'admin', params: ['id'] }],
  ['/api/concerns', 'get', { tag: 'Catalog', summary: 'List skin/hair concerns' }],
  ['/api/concerns/search', 'get', { tag: 'Catalog', summary: 'Products for a concern', query: [{ name: 'concernId', schema: { type: 'string' } }, ...pageQuery] }],

  // Cart & wishlist
  ['/api/cart', 'get', { tag: 'Cart', summary: 'Get my cart with totals', access: 'user' }],
  ['/api/cart/items', 'post', { tag: 'Cart', summary: 'Add product to cart', access: 'user', body: 'CartItemInput' }],
  ['/api/cart/items/{itemId}', 'put', { tag: 'Cart', summary: 'Change quantity', access: 'user', params: ['itemId'], body: 'QuantityInput' }],
  ['/api/cart/items/{itemId}', 'delete', { tag: 'Cart', summary: 'Remove item', access: 'user', params: ['itemId'] }],
  ['/api/cart', 'delete', { tag: 'Cart', summary: 'Empty cart', access: 'user' }],
  ['/api/wishlist', 'get', { tag: 'Wishlist', summary: 'Get my wishlist', access: 'user' }],
  ['/api/wishlist/items', 'post', { tag: 'Wishlist', summary: 'Add to wishlist', access: 'user', body: 'ProductRef' }],
  ['/api/wishlist/items/{productId}', 'delete', { tag: 'Wishlist', summary: 'Remove from wishlist', access: 'user', params: ['productId'] }],
  ['/api/wishlist', 'delete', { tag: 'Wishlist', summary: 'Clear wishlist', access: 'user' }],

  // Addresses & orders
  ['/api/addresses', 'get', { tag: 'Addresses', summary: 'My addresses', access: 'user' }],
  ['/api/addresses', 'post', { tag: 'Addresses', summary: 'Add address', access: 'user', body: 'AddressInput', ok: 201 }],
  ['/api/addresses/{id}', 'get', { tag: 'Addresses', summary: 'Get address', access: 'user', params: ['id'] }],
  ['/api/addresses/{id}', 'put', { tag: 'Addresses', summary: 'Update address', access: 'user', params: ['id'], body: 'AddressInput' }],
  ['/api/addresses/{id}', 'delete', { tag: 'Addresses', summary: 'Delete address', access: 'user', params: ['id'] }],
  ['/api/orders', 'post', {
    tag: 'Orders', summary: 'Place an order (atomic stock reservation, optional coupon)', access: 'user', body: 'OrderInput', ok: 201,
  }],
  ['/api/orders', 'get', { tag: 'Orders', summary: 'My order history', access: 'user' }],
  ['/api/orders/{id}', 'get', { tag: 'Orders', summary: 'Order details', access: 'user', params: ['id'] }],
  ['/api/orders/{id}/cancel', 'put', { tag: 'Orders', summary: 'Cancel a pending order (restocks items)', access: 'user', params: ['id'] }],
  ['/api/orders/admin/all', 'get', {
    tag: 'Orders', summary: 'All orders', access: 'admin',
    query: [...pageQuery, { name: 'status', schema: ref('OrderStatus') }],
  }],
  ['/api/orders/admin/{id}', 'put', { tag: 'Orders', summary: 'Update order status', access: 'admin', params: ['id'], body: 'StatusInput' }],

  // Reviews
  ['/api/reviews/products/{productId}', 'get', { tag: 'Reviews', summary: 'Reviews and rating stats for a product', params: ['productId'], query: pageQuery }],
  ['/api/reviews', 'post', { tag: 'Reviews', summary: 'Review a product (one per user)', access: 'user', body: 'ReviewInput', ok: 201 }],
  ['/api/reviews/{reviewId}', 'put', { tag: 'Reviews', summary: 'Edit my review', access: 'user', params: ['reviewId'], body: 'ReviewUpdateInput' }],
  ['/api/reviews/{reviewId}', 'delete', { tag: 'Reviews', summary: 'Delete my review (admins can delete any)', access: 'user', params: ['reviewId'] }],
  ['/api/reviews/user/my-reviews', 'get', { tag: 'Reviews', summary: 'My reviews', access: 'user' }],
  ['/api/admin/reviews', 'get', { tag: 'Reviews', summary: 'All reviews', access: 'admin', query: pageQuery }],

  // Offers
  ['/api/offers/active', 'get', { tag: 'Offers', summary: 'Active homepage offers' }],
  ['/api/offers/apply', 'post', { tag: 'Offers', summary: 'Preview a coupon discount', body: 'ApplyOfferInput' }],
  ['/api/offers/{id}', 'get', { tag: 'Offers', summary: 'Offer details', params: ['id'] }],
  ['/api/offers', 'get', { tag: 'Offers', summary: 'All offers', access: 'admin' }],
  ['/api/offers', 'post', { tag: 'Offers', summary: 'Create offer', access: 'admin', body: 'OfferInput', ok: 201 }],
  ['/api/offers/{id}', 'put', { tag: 'Offers', summary: 'Update offer', access: 'admin', params: ['id'], body: 'OfferInput' }],
  ['/api/offers/{id}', 'delete', { tag: 'Offers', summary: 'Delete offer', access: 'admin', params: ['id'] }],
  ['/api/offers/upload-image', 'post', { tag: 'Offers', summary: 'Upload offer banner', access: 'admin', multipart: 'image' }],

  // Admin: products, analytics, settings
  ['/api/admin/products', 'get', { tag: 'Admin · Products', summary: 'Inventory list with filters', access: 'admin', query: pageQuery }],
  ['/api/admin/products', 'post', { tag: 'Admin · Products', summary: 'Create product (resolves category hierarchy by id, name or slug)', access: 'admin', body: 'ProductInput', ok: 201 }],
  ['/api/admin/products/stats', 'get', { tag: 'Admin · Products', summary: 'Inventory statistics', access: 'admin' }],
  ['/api/admin/products/bulk', 'patch', { tag: 'Admin · Products', summary: 'Bulk update products', access: 'admin', body: 'BulkUpdateInput' }],
  ['/api/admin/products/upload-images', 'post', { tag: 'Admin · Products', summary: 'Upload up to 5 product images', access: 'admin', multipart: 'images' }],
  ['/api/admin/products/{id}', 'get', { tag: 'Admin · Products', summary: 'Product with sales & review stats', access: 'admin', params: ['id'] }],
  ['/api/admin/products/{id}', 'put', { tag: 'Admin · Products', summary: 'Update product', access: 'admin', params: ['id'], body: 'ProductInput' }],
  ['/api/admin/products/{id}', 'delete', { tag: 'Admin · Products', summary: 'Delete product', access: 'admin', params: ['id'] }],
  ['/api/admin/analytics/dashboard', 'get', { tag: 'Admin · Analytics', summary: 'Dashboard KPIs', access: 'admin' }],
  ['/api/admin/analytics/revenue-trends', 'get', { tag: 'Admin · Analytics', summary: 'Revenue over time', access: 'admin' }],
  ['/api/admin/analytics/top-products', 'get', { tag: 'Admin · Analytics', summary: 'Top products', access: 'admin' }],
  ['/api/admin/analytics/sales-by-category', 'get', { tag: 'Admin · Analytics', summary: 'Sales by category', access: 'admin' }],
  ['/api/admin/analytics/customer-growth', 'get', { tag: 'Admin · Analytics', summary: 'New customers over time', access: 'admin' }],
  ['/api/admin/analytics/recent-orders', 'get', { tag: 'Admin · Analytics', summary: 'Latest orders', access: 'admin' }],
  ['/api/admin/settings', 'get', { tag: 'Admin · Settings', summary: 'Store settings', access: 'admin' }],
  ['/api/admin/settings', 'put', { tag: 'Admin · Settings', summary: 'Update store settings', access: 'admin' }],
];

const paths: Record<string, Record<string, unknown>> = {
  '/health': { get: { tags: ['System'], summary: 'Liveness check', responses: { 200: { description: 'OK' } } } },
};
for (const [path, method, op] of routes) {
  paths[path] ??= {};
  paths[path][method] = operation(op);
}

const str = { type: 'string' } as const;
const num = { type: 'number' } as const;
const int = { type: 'integer' } as const;

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'GlowCart API',
    version: '1.0.0',
    description:
      'REST API for a beauty & cosmetics e-commerce platform: catalog with a 3-level category hierarchy, ' +
      'cart, wishlist, checkout with coupons, reviews, and an admin dashboard with analytics.\n\n' +
      'Authenticate via `POST /api/auth/login`, then click **Authorize** and paste the token.',
  },
  servers: [{ url: '/' }],
  tags: [
    'System', 'Auth', 'Users', 'Products', 'Catalog', 'Cart', 'Wishlist', 'Addresses', 'Orders',
    'Reviews', 'Offers', 'Admin · Products', 'Admin · Analytics', 'Admin · Settings',
  ].map((name) => ({ name })),
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: str,
          details: { type: 'array', items: { type: 'object', properties: { path: str, message: str } } },
        },
      },
      OrderStatus: { type: 'string', enum: ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] },
      RegisterInput: {
        type: 'object',
        required: ['firstName', 'email', 'password'],
        properties: {
          firstName: { ...str, example: 'Ayesha' },
          lastName: { ...str, example: 'Rahman' },
          email: { ...str, format: 'email', example: 'ayesha@example.com' },
          password: { ...str, minLength: 8, example: 'secret123' },
          phone: { ...str, example: '+8801700000000' },
        },
      },
      LoginInput: {
        type: 'object',
        required: ['email', 'password'],
        properties: { email: { ...str, format: 'email', example: 'admin@glowcart.dev' }, password: { ...str, example: 'Admin1234' } },
      },
      ProfileInput: { type: 'object', properties: { firstName: str, lastName: str, phone: str } },
      AdminUserInput: {
        type: 'object',
        properties: { firstName: str, lastName: str, email: str, phone: str, role: { ...str, enum: ['USER', 'ADMIN'] } },
      },
      RoleInput: { type: 'object', required: ['role'], properties: { role: { ...str, enum: ['USER', 'ADMIN'] } } },
      ProductRef: { type: 'object', required: ['productId'], properties: { productId: str } },
      CartItemInput: {
        type: 'object',
        required: ['productId'],
        properties: { productId: str, quantity: { ...int, minimum: 1, maximum: 100, default: 1 } },
      },
      QuantityInput: { type: 'object', required: ['quantity'], properties: { quantity: { ...int, minimum: 1, maximum: 100 } } },
      AddressInput: {
        type: 'object',
        required: ['fullName', 'phone', 'address', 'city', 'state', 'zipCode'],
        properties: {
          fullName: str, phone: str, address: str,
          city: { ...str, example: 'Dhaka' }, state: str, zipCode: str, isDefault: { type: 'boolean' },
        },
      },
      OrderInput: {
        type: 'object',
        required: ['addressId', 'items'],
        properties: {
          addressId: str,
          items: {
            type: 'array',
            minItems: 1,
            items: { type: 'object', required: ['productId', 'quantity'], properties: { productId: str, quantity: int } },
          },
          couponCode: { ...str, example: 'WELCOME10' },
        },
      },
      StatusInput: { type: 'object', required: ['status'], properties: { status: ref('OrderStatus') } },
      ReviewInput: {
        type: 'object',
        required: ['productId', 'rating'],
        properties: { productId: str, rating: { ...int, minimum: 1, maximum: 5 }, comment: str },
      },
      ReviewUpdateInput: {
        type: 'object',
        required: ['rating'],
        properties: { rating: { ...int, minimum: 1, maximum: 5 }, comment: str },
      },
      ApplyOfferInput: {
        type: 'object',
        required: ['code', 'cartTotal'],
        properties: { code: { ...str, example: 'WELCOME10' }, cartTotal: { ...num, example: 1500 } },
      },
      OfferInput: {
        type: 'object',
        required: ['name', 'code', 'type', 'discountType', 'discountValue', 'startDate', 'endDate'],
        properties: {
          name: str, code: str, type: str,
          discountType: { ...str, example: 'PERCENTAGE' }, discountValue: num,
          minPurchase: num, maxDiscount: num, usageLimit: int,
          startDate: { ...str, format: 'date-time' }, endDate: { ...str, format: 'date-time' },
          productIds: { type: 'array', items: str },
        },
      },
      CategoryInput: {
        type: 'object',
        required: ['name', 'slug'],
        properties: { name: str, slug: str, description: str, image: str, image2: str, image3: str },
      },
      BrandInput: { type: 'object', required: ['name', 'slug'], properties: { name: str, slug: str, logo: str } },
      ProductInput: {
        type: 'object',
        required: ['name', 'slug', 'price'],
        properties: {
          name: str, slug: str, description: str,
          price: num, salePrice: num, stock: int,
          images: { type: 'array', items: str }, featured: { type: 'boolean' },
          subCategoryId: str, subCategoryName: str, subCategorySlug: str,
          categoryId: str, typeId: str, brandId: str, brandName: str, concernId: str,
        },
      },
      BulkUpdateInput: {
        type: 'object',
        required: ['productIds', 'updates'],
        properties: {
          productIds: { type: 'array', items: str },
          updates: { type: 'object', properties: { featured: { type: 'boolean' }, stock: int, categoryId: str, brandId: str } },
        },
      },
    },
  },
  paths,
} as const;
