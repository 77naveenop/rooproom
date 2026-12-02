import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { requirePermission } from '../../common/middleware/auth';
import { recordAudit } from '../../common/audit';
import { AppError, NotFoundError } from '../../common/errors';

export const adminCatalogueRouter = Router();

function getDateRange(preset?: string, from?: string, to?: string): { start: Date; end: Date } {
  const now = new Date();
  const end = to ? new Date(to) : now;
  let start = new Date(now);
  if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === '7d') {
    start.setDate(now.getDate() - 7);
  } else if (preset === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (preset === 'custom' && from) {
    start = new Date(from);
  } else {
    start.setDate(now.getDate() - 30);
  }
  return { start, end };
}

adminCatalogueRouter.get(
  '/dashboard',
  requirePermission('dashboard:read'),
  asyncHandler(async (req, res) => {
    const { preset = '30d', from, to } = req.query as Record<string, string>;
    const { start, end } = getDateRange(preset, from, to);

    const [
      ordersInRange,
      totalProducts,
      inventories,
      pendingCustomRequests,
      channels,
      recentOrders,
      topItems,
    ] = await Promise.all([
      prisma.order.findMany({
        where: { placedAt: { gte: start, lte: end } },
        include: { salesChannel: true },
      }),
      prisma.product.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.inventory.findMany({
        include: { product: { select: { name: true, sku: true } }, variant: { select: { title: true, sku: true } } },
      }),
      prisma.customRequest.count({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'QUOTATION_SENT', 'PAYMENT_PENDING'] } },
      }),
      prisma.salesChannel.findMany(),
      prisma.order.findMany({
        take: 8,
        orderBy: { placedAt: 'desc' },
        include: { salesChannel: { select: { name: true, code: true } } },
      }),
      prisma.orderItem.groupBy({
        by: ['title', 'sku'],
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { lineTotal: 'desc' } },
        take: 5,
      }),
    ]);

    const validOrders = ordersInRange.filter((o) => !['CANCELLED', 'FAILED'].includes(o.status));
    const totalRevenue = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const pendingOrders = ordersInRange.filter((o) =>
      ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'PACKED'].includes(o.status)
    ).length;
    const completedOrders = ordersInRange.filter((o) => o.status === 'DELIVERED').length;
    const affiliateSales = validOrders
      .filter((o) => Boolean(o.affiliateId))
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    const lowStockItems = inventories
      .filter((i) => i.availableQty <= i.reorderLevel)
      .map((i) => ({
        id: i.id,
        sku: i.variant?.sku || i.product.sku,
        name: i.product.name,
        variant: i.variant?.title || null,
        availableQty: i.availableQty,
        reorderLevel: i.reorderLevel,
      }));

    const channelBreakdown = channels.map((ch) => {
      const chOrders = validOrders.filter((o) => o.salesChannelId === ch.id);
      return {
        code: ch.code,
        name: ch.name,
        orders: chOrders.length,
        revenue: chOrders.reduce((s, o) => s + Number(o.totalAmount), 0),
      };
    });

    // Daily revenue series
    const dayMap = new Map<string, number>();
    for (const o of validOrders) {
      const key = o.placedAt.toISOString().slice(0, 10);
      dayMap.set(key, (dayMap.get(key) || 0) + Number(o.totalAmount));
    }
    const revenueSeries = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, revenue]) => ({ date, revenue }));

    res.json({
      range: { start, end, preset },
      kpis: {
        totalRevenue,
        totalOrders: ordersInRange.length,
        pendingOrders,
        completedOrders,
        totalProducts,
        lowStockCount: lowStockItems.length,
        pendingCustomRequests,
        affiliateSales,
      },
      lowStockItems,
      channelBreakdown,
      revenueSeries,
      recentOrders,
      bestSellingProducts: topItems.map((t) => ({
        sku: t.sku,
        title: t.title,
        unitsSold: t._sum.quantity || 0,
        revenue: Number(t._sum.lineTotal || 0),
      })),
    });
  })
);

// Products CRUD
adminCatalogueRouter.get(
  '/products',
  requirePermission('products:manage'),
  asyncHandler(async (_req, res) => {
    const products = await prisma.product.findMany({
      include: {
        category: true,
        images: true,
        variants: true,
        inventory: true,
        channelMappings: { include: { salesChannel: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ products });
  })
);

const productSchema = z.object({
  sku: z.string().min(2).max(50),
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(180),
  shortDescription: z.string().max(300).optional(),
  description: z.string().min(5),
  materialCare: z.string().max(400).optional(),
  categoryId: z.string().min(1),
  baseCostPrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(1),
  mrp: z.coerce.number().min(1).optional().nullable(),
  compareAtPrice: z.coerce.number().min(1).optional().nullable(),
  taxRate: z.coerce.number().min(0).max(28).default(12),
  weightGrams: z.coerce.number().int().min(1).default(45),
  tags: z.array(z.string()).default([]),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(300).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).default('ACTIVE'),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  imageUrl: z.string().optional(),
  initialStock: z.coerce.number().int().min(0).default(20),
});

adminCatalogueRouter.post(
  '/products',
  requirePermission('products:manage'),
  validateBody(productSchema),
  asyncHandler(async (req, res) => {
    const { imageUrl, initialStock, ...data } = req.body;
    const defaultLoc = await prisma.inventoryLocation.findFirst({ where: { isDefault: true } });
    if (!defaultLoc) throw new AppError('Default inventory location missing', 500);

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: { ...data, isSampleData: false },
      });
      if (imageUrl) {
        await tx.productImage.create({
          data: { productId: product.id, url: imageUrl, altText: product.name, isPrimary: true },
        });
      }
      const inv = await tx.inventory.create({
        data: {
          locationId: defaultLoc.id,
          productId: product.id,
          availableQty: initialStock,
        },
      });
      await tx.inventoryMovement.create({
        data: {
          inventoryId: inv.id,
          type: 'RESTOCK',
          quantityDelta: initialStock,
          referenceType: 'PRODUCT_CREATE',
          referenceId: product.id,
          createdById: req.user!.id,
          note: 'Initial stock on product creation',
        },
      });
      return product;
    });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PRODUCT_CREATE',
      entityType: 'Product',
      entityId: created.id,
      afterJson: created,
    });

    res.status(201).json({ product: created });
  })
);

adminCatalogueRouter.patch(
  '/products/:id',
  requirePermission('products:manage'),
  validateBody(productSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError('Product not found');

    const { imageUrl, initialStock: _ignored, ...updateData } = req.body;
    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: updateData,
    });

    if (imageUrl) {
      const primary = await prisma.productImage.findFirst({
        where: { productId: existing.id, isPrimary: true },
      });
      if (primary) {
        await prisma.productImage.update({ where: { id: primary.id }, data: { url: imageUrl } });
      } else {
        await prisma.productImage.create({
          data: { productId: existing.id, url: imageUrl, altText: updated.name, isPrimary: true },
        });
      }
    }

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PRODUCT_UPDATE',
      entityType: 'Product',
      entityId: updated.id,
      beforeJson: existing,
      afterJson: updated,
    });

    res.json({ product: updated });
  })
);

adminCatalogueRouter.post(
  '/products/:id/archive',
  requirePermission('products:manage'),
  asyncHandler(async (req, res) => {
    const updated = await prisma.product.update({
      where: { id: String(req.params.id) },
      data: { status: 'ARCHIVED' },
    });
    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PRODUCT_ARCHIVE',
      entityType: 'Product',
      entityId: updated.id,
    });
    res.json({ product: updated });
  })
);

adminCatalogueRouter.post(
  '/products/:id/variants',
  requirePermission('products:manage'),
  validateBody(
    z.object({
      sku: z.string().min(2),
      title: z.string().min(1),
      colorName: z.string().min(1),
      colorHex: z.string().optional(),
      sellingPrice: z.coerce.number().optional(),
      initialStock: z.coerce.number().int().min(0).default(15),
    })
  ),
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
    if (!product) throw new NotFoundError('Product not found');
    const loc = await prisma.inventoryLocation.findFirst({ where: { isDefault: true } });
    if (!loc) throw new AppError('Default inventory location missing', 500);

    const { initialStock, ...variantData } = req.body;
    const variant = await prisma.$transaction(async (tx) => {
      const v = await tx.productVariant.create({
        data: {
          ...variantData,
          productId: product.id,
          sellingPrice: variantData.sellingPrice ?? product.sellingPrice,
          costPrice: product.baseCostPrice,
        },
      });
      const inv = await tx.inventory.create({
        data: {
          locationId: loc.id,
          productId: product.id,
          variantId: v.id,
          availableQty: initialStock,
        },
      });
      await tx.inventoryMovement.create({
        data: {
          inventoryId: inv.id,
          type: 'RESTOCK',
          quantityDelta: initialStock,
          referenceType: 'VARIANT_CREATE',
          referenceId: v.id,
          createdById: req.user!.id,
        },
      });
      return v;
    });
    res.status(201).json({ variant });
  })
);

// Categories CRUD
adminCatalogueRouter.get(
  '/categories',
  requirePermission('categories:manage'),
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    res.json({ categories });
  })
);

adminCatalogueRouter.post(
  '/categories',
  requirePermission('categories:manage'),
  validateBody(
    z.object({
      name: z.string().min(2).max(80),
      slug: z.string().min(2).max(80),
      description: z.string().max(300).optional(),
      imageUrl: z.string().optional(),
      sortOrder: z.coerce.number().int().default(0),
      isActive: z.boolean().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const category = await prisma.category.create({ data: req.body });
    res.status(201).json({ category });
  })
);

adminCatalogueRouter.patch(
  '/categories/:id',
  requirePermission('categories:manage'),
  asyncHandler(async (req, res) => {
    const category = await prisma.category.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ category });
  })
);

// Inventory & Movements
adminCatalogueRouter.get(
  '/inventory',
  requirePermission('inventory:manage'),
  asyncHandler(async (_req, res) => {
    const [items, locations, movements] = await Promise.all([
      prisma.inventory.findMany({
        include: {
          location: true,
          product: { select: { id: true, sku: true, name: true, baseCostPrice: true } },
          variant: { select: { id: true, sku: true, title: true, colorName: true } },
        },
        orderBy: { availableQty: 'asc' },
      }),
      prisma.inventoryLocation.findMany(),
      prisma.inventoryMovement.findMany({
        take: 40,
        orderBy: { createdAt: 'desc' },
        include: {
          inventory: {
            include: {
              product: { select: { name: true, sku: true } },
              variant: { select: { title: true } },
            },
          },
          createdBy: { select: { name: true } },
        },
      }),
    ]);

    res.json({ items, locations, movements });
  })
);

adminCatalogueRouter.post(
  '/inventory/adjust',
  requirePermission('inventory:manage'),
  validateBody(
    z.object({
      inventoryId: z.string().min(1),
      type: z.enum(['RESTOCK', 'DAMAGE', 'ADJUSTMENT']),
      quantityDelta: z.number().int().refine((n) => n !== 0, 'Delta cannot be 0'),
      reorderLevel: z.number().int().min(0).optional(),
      note: z.string().min(2).max(200),
    })
  ),
  asyncHandler(async (req, res) => {
    const inv = await prisma.inventory.findUnique({ where: { id: req.body.inventoryId } });
    if (!inv) throw new NotFoundError('Inventory record not found');

    const newAvailable = inv.availableQty + req.body.quantityDelta;
    if (newAvailable < 0) {
      throw new AppError('Available stock cannot drop below zero', 400, 'NEGATIVE_STOCK');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.inventory.update({
        where: { id: inv.id },
        data: {
          availableQty: newAvailable,
          ...(req.body.type === 'DAMAGE' && req.body.quantityDelta < 0
            ? { damagedQty: { increment: Math.abs(req.body.quantityDelta) } }
            : {}),
          ...(typeof req.body.reorderLevel === 'number' ? { reorderLevel: req.body.reorderLevel } : {}),
        },
      });
      await tx.inventoryMovement.create({
        data: {
          inventoryId: inv.id,
          type: req.body.type,
          quantityDelta: req.body.quantityDelta,
          referenceType: 'ADMIN_ADJUSTMENT',
          note: req.body.note,
          createdById: req.user!.id,
        },
      });
      return record;
    });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'INVENTORY_ADJUST',
      entityType: 'Inventory',
      entityId: inv.id,
      beforeJson: { availableQty: inv.availableQty },
      afterJson: { availableQty: updated.availableQty, note: req.body.note },
    });

    res.json({ inventory: updated });
  })
);
