import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { NotFoundError } from '../../common/errors';

export const accountRouter = Router();

accountRouter.use(requireAuth);

accountRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { customerProfile: true },
    });
    if (!user) throw new NotFoundError('User not found');
    res.json({
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        marketingOptIn: user.customerProfile?.marketingOptIn ?? true,
        loyaltyTier: user.customerProfile?.loyaltyTier ?? 'BRONZE',
      },
    });
  })
);

accountRouter.patch(
  '/profile',
  validateBody(
    z.object({
      name: z.string().min(2).max(100).optional(),
      phone: z.string().min(8).max(16).optional(),
      marketingOptIn: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { name, phone, marketingOptIn } = req.body;
    if (name || phone) {
      await prisma.user.update({
        where: { id: req.user!.id },
        data: {
          ...(name ? { name: name.trim() } : {}),
          ...(phone ? { phone: phone.trim() } : {}),
        },
      });
    }
    if (typeof marketingOptIn === 'boolean') {
      await prisma.customerProfile.upsert({
        where: { userId: req.user!.id },
        update: { marketingOptIn },
        create: { userId: req.user!.id, marketingOptIn },
      });
    }
    res.json({ ok: true });
  })
);

accountRouter.get(
  '/addresses',
  asyncHandler(async (req, res) => {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ addresses });
  })
);

const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  recipientName: z.string().min(2).max(100),
  phone: z.string().min(8).max(16),
  line1: z.string().min(4).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  postalCode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit PIN code required'),
  country: z.string().default('India'),
  isDefault: z.boolean().default(false),
});

accountRouter.post(
  '/addresses',
  validateBody(addressSchema),
  asyncHandler(async (req, res) => {
    if (req.body.isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user!.id },
        data: { isDefault: false },
      });
    }
    const address = await prisma.address.create({
      data: { ...req.body, userId: req.user!.id },
    });
    res.status(201).json({ address });
  })
);

accountRouter.delete(
  '/addresses/:id',
  asyncHandler(async (req, res) => {
    await prisma.address.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ ok: true });
  })
);

accountRouter.get(
  '/wishlist',
  asyncHandler(async (req, res) => {
    const wishlist = await prisma.wishlist.upsert({
      where: { userId: req.user!.id },
      update: {},
      create: { userId: req.user!.id },
      include: {
        items: {
          include: {
            product: { include: { images: true, category: true } },
            variant: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    res.json({
      items: wishlist.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        slug: item.product.slug,
        name: item.product.name,
        categoryName: item.product.category.name,
        sellingPrice: Number(item.variant?.sellingPrice ?? item.product.sellingPrice),
        imageUrl: item.product.images.find((i) => i.isPrimary)?.url || item.product.images[0]?.url || '',
      })),
    });
  })
);

accountRouter.post(
  '/wishlist',
  validateBody(z.object({ productId: z.string().min(1), variantId: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const wishlist = await prisma.wishlist.upsert({
      where: { userId: req.user!.id },
      update: {},
      create: { userId: req.user!.id },
    });

    const existing = await prisma.wishlistItem.findFirst({
      where: {
        wishlistId: wishlist.id,
        productId: req.body.productId,
        variantId: req.body.variantId ?? null,
      },
    });

    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      return res.json({ saved: false });
    }

    await prisma.wishlistItem.create({
      data: {
        wishlistId: wishlist.id,
        productId: req.body.productId,
        variantId: req.body.variantId ?? null,
      },
    });
    res.status(201).json({ saved: true });
  })
);

accountRouter.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      orderBy: { placedAt: 'desc' },
      include: {
        items: true,
        shipments: true,
        payments: true,
        returns: true,
      },
    });
    res.json({ orders });
  })
);

accountRouter.get(
  '/coupons',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        isActive: true,
        OR: [{ endsAt: null }, { endsAt: { gte: now } }],
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ coupons });
  })
);

accountRouter.post(
  '/reviews',
  validateBody(
    z.object({
      productId: z.string().min(1),
      rating: z.number().int().min(1).max(5),
      title: z.string().max(120).optional(),
      comment: z.string().min(5).max(1000),
    })
  ),
  asyncHandler(async (req, res) => {
    const review = await prisma.review.create({
      data: {
        productId: req.body.productId,
        userId: req.user!.id,
        rating: req.body.rating,
        title: req.body.title,
        comment: req.body.comment,
        status: 'APPROVED',
      },
    });
    res.status(201).json({ review });
  })
);

accountRouter.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { userId: req.user!.id },
      include: { product: { select: { name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ reviews });
  })
);
