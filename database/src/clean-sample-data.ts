import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Cleaning sample/dummy data from ROOPROOM database...');

  const sampleProducts = await prisma.product.findMany({
    where: { isSampleData: true },
    select: { id: true, sku: true, name: true },
  });
  const sampleIds = sampleProducts.map((p) => p.id);

  if (sampleIds.length > 0) {
    await prisma.orderItem.updateMany({
      where: { productId: { in: sampleIds } },
      data: { productId: null, variantId: null },
    });
    await prisma.cartItem.deleteMany({
      where: { productId: { in: sampleIds } },
    });
    await prisma.wishlistItem.deleteMany({
      where: { productId: { in: sampleIds } },
    });
    await prisma.affiliateLink.deleteMany({
      where: { productId: { in: sampleIds } },
    });

    const deletedProds = await prisma.product.deleteMany({
      where: { id: { in: sampleIds } },
    });
    console.log(`Deleted ${deletedProds.count} sample products.`);
  } else {
    console.log('No sample products found.');
  }

  // Clean sample coupons
  const sampleCoupons = await prisma.coupon.findMany({
    where: { code: { in: ['WELCOME10', 'KAVYA10'] } },
    select: { id: true },
  });
  if (sampleCoupons.length > 0) {
    const cIds = sampleCoupons.map((c) => c.id);
    await prisma.order.updateMany({ where: { couponId: { in: cIds } }, data: { couponId: null } });
    await prisma.coupon.deleteMany({ where: { id: { in: cIds } } });
    console.log(`Deleted ${cIds.length} sample coupons.`);
  }

  // Clean sample affiliate
  const sampleAff = await prisma.affiliate.findMany({
    where: { email: 'kavya.creator@example.com' },
    select: { id: true },
  });
  if (sampleAff.length > 0) {
    const aIds = sampleAff.map((a) => a.id);
    await prisma.order.updateMany({ where: { affiliateId: { in: aIds } }, data: { affiliateId: null } });
    await prisma.affiliate.deleteMany({ where: { id: { in: aIds } } });
    console.log(`Deleted ${aIds.length} sample affiliates.`);
  }

  // Clean sample demo customer/creator users
  const deletedUsers = await prisma.user.deleteMany({
    where: {
      email: { in: ['meera@example.com', 'kavya.creator@example.com'] },
      orders: { none: {} },
    },
  });
  console.log(`Deleted ${deletedUsers.count} demo users.`);

  const remainingProducts = await prisma.product.findMany({
    select: { sku: true, name: true, status: true, isSampleData: true },
  });
  console.log('Remaining live products:', remainingProducts);
}

main()
  .catch((e) => {
    console.error('Cleanup failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
