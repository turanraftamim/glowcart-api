/**
 * Seeds a demo store: an admin + customer account, a category hierarchy,
 * brands, concerns, products and a welcome coupon. Safe to run repeatedly (upserts).
 *
 *   npm run prisma:seed
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const concerns = [
  'Acne', 'Anti-Aging', 'Dandruff', 'Dry Skin', 'Hair Fall',
  'Oil Control', 'Pore Care', 'Hyperpigmentation', 'Hair Thinning', 'Sun Protection',
];

const toSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// category → type → subcategories
const hierarchy: Record<string, Record<string, string[]>> = {
  Skin: { Cleansers: ['Face Wash', 'Micellar Water'], Moisturizers: ['Day Cream', 'Night Cream'], Sunscreen: ['Gel Sunscreen'] },
  Makeup: { Face: ['Foundation', 'Primer'], Lips: ['Lipstick', 'Lip Gloss'] },
  Hair: { 'Hair Care': ['Shampoo', 'Conditioner', 'Hair Oil'] },
};

const brands = ['Lumière', 'Verdant Botanics', 'Northwind Labs', 'Coral Bloom'];

const products: Array<{
  name: string; price: number; salePrice?: number; stock: number; sub: string; brand: string; concern?: string; featured?: boolean;
}> = [
  { name: 'Gentle Foaming Face Wash', price: 650, salePrice: 520, stock: 120, sub: 'Face Wash', brand: 'Verdant Botanics', concern: 'Acne', featured: true },
  { name: 'Hydra Boost Day Cream SPF 15', price: 1450, stock: 60, sub: 'Day Cream', brand: 'Lumière', concern: 'Dry Skin', featured: true },
  { name: 'Retinol Repair Night Cream', price: 2200, salePrice: 1890, stock: 35, sub: 'Night Cream', brand: 'Northwind Labs', concern: 'Anti-Aging' },
  { name: 'Invisible Gel Sunscreen SPF 50', price: 990, stock: 200, sub: 'Gel Sunscreen', brand: 'Coral Bloom', concern: 'Sun Protection', featured: true },
  { name: 'Soft Matte Foundation', price: 1350, stock: 80, sub: 'Foundation', brand: 'Lumière', concern: 'Oil Control' },
  { name: 'Velvet Rose Lipstick', price: 850, salePrice: 690, stock: 150, sub: 'Lipstick', brand: 'Coral Bloom', featured: true },
  { name: 'Anti-Dandruff Herbal Shampoo', price: 540, stock: 90, sub: 'Shampoo', brand: 'Verdant Botanics', concern: 'Dandruff' },
  { name: 'Onion & Rosemary Hair Oil', price: 720, stock: 0, sub: 'Hair Oil', brand: 'Verdant Botanics', concern: 'Hair Fall' },
];

async function main() {
  console.log('Seeding...');

  const [adminHash, customerHash] = await Promise.all([bcrypt.hash('Admin1234', 10), bcrypt.hash('Customer1234', 10)]);
  await prisma.user.upsert({
    where: { email: 'admin@glowcart.dev' },
    update: {},
    create: { email: 'admin@glowcart.dev', password: adminHash, firstName: 'Store', lastName: 'Admin', role: 'ADMIN' },
  });
  await prisma.user.upsert({
    where: { email: 'customer@glowcart.dev' },
    update: {},
    create: { email: 'customer@glowcart.dev', password: customerHash, firstName: 'Demo', lastName: 'Customer' },
  });

  for (const name of concerns) {
    await prisma.concern.upsert({ where: { slug: toSlug(name) }, update: {}, create: { name, slug: toSlug(name) } });
  }

  for (const name of brands) {
    await prisma.brand.upsert({ where: { slug: toSlug(name) }, update: {}, create: { name, slug: toSlug(name) } });
  }

  for (const [categoryName, types] of Object.entries(hierarchy)) {
    const category = await prisma.category.upsert({
      where: { slug: toSlug(categoryName) },
      update: {},
      create: { name: categoryName, slug: toSlug(categoryName) },
    });
    for (const [typeName, subs] of Object.entries(types)) {
      const type = await prisma.type.upsert({
        where: { categoryId_slug: { categoryId: category.id, slug: toSlug(typeName) } },
        update: {},
        create: { name: typeName, slug: toSlug(typeName), categoryId: category.id },
      });
      for (const subName of subs) {
        await prisma.subCategory.upsert({
          where: { typeId_slug: { typeId: type.id, slug: toSlug(subName) } },
          update: {},
          create: { name: subName, slug: toSlug(subName), typeId: type.id },
        });
      }
    }
  }

  for (const p of products) {
    const sub = await prisma.subCategory.findFirstOrThrow({ where: { name: p.sub }, include: { Type: true } });
    const brand = await prisma.brand.findUniqueOrThrow({ where: { slug: toSlug(p.brand) } });
    const concern = p.concern ? await prisma.concern.findUnique({ where: { slug: toSlug(p.concern) } }) : null;

    await prisma.product.upsert({
      where: { slug: toSlug(p.name) },
      update: {},
      create: {
        name: p.name,
        slug: toSlug(p.name),
        description: `${p.name} by ${p.brand}.`,
        price: p.price,
        salePrice: p.salePrice ?? null,
        stock: p.stock,
        featured: p.featured ?? false,
        images: [],
        subCategoryId: sub.id,
        typeId: sub.typeId,
        categoryId: sub.Type.categoryId,
        brandId: brand.id,
        concernId: concern?.id ?? null,
      },
    });
  }

  const now = new Date();
  await prisma.offer.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: {
      name: 'Welcome 10% off',
      code: 'WELCOME10',
      type: 'COUPON',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      minPurchase: 500,
      maxDiscount: 300,
      startDate: now,
      endDate: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
    },
  });

  console.log('Seed complete.');
  console.log('  Admin:    admin@glowcart.dev / Admin1234');
  console.log('  Customer: customer@glowcart.dev / Customer1234');
  console.log('  Coupon:   WELCOME10');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
