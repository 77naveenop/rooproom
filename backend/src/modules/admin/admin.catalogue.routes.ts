import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { requirePermission } from '../../common/middleware/auth';
import { recordAudit } from '../../common/audit';
import { AppError, NotFoundError } from '../../common/errors';
import { getCached, setCached, invalidateCacheByPrefix } from '../../common/cache';
import {
  productImageUploadMiddleware,
  productMultiImageUploadMiddleware,
  saveUploadedMedia,
} from '../../common/media';
import {
  deleteProductExtraDetails,
  getProductExtraDetailsMap,
  saveProductExtraDetails,
} from '../../common/productDetails';
import {
  latestCategoryProductQuery,
  resolveCategoryImage,
} from '../catalogue/catalogue.routes';

export const adminCatalogueRouter = Router();

function invalidateCatalogueAndDashboardCache() {
  invalidateCacheByPrefix('catalogue:');
  invalidateCacheByPrefix('admin-dash:');
  invalidateCacheByPrefix('admin-cat:');
}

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
    const dashCacheKey = `admin-dash:${preset}:${from || ''}:${to || ''}`;
    const cachedDash = getCached<any>(dashCacheKey);
    if (cachedDash) {
      res.json(cachedDash);
      return;
    }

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
        select: {
          id: true,
          status: true,
          totalAmount: true,
          affiliateId: true,
          salesChannelId: true,
          placedAt: true,
        },
      }),
      prisma.product.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.inventory.findMany({
        where: { availableQty: { lte: 25 } },
        select: {
          id: true,
          availableQty: true,
          reorderLevel: true,
          product: { select: { name: true, sku: true } },
          variant: { select: { title: true, sku: true } },
        },
      }),
      prisma.customRequest.count({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'QUOTATION_SENT', 'PAYMENT_PENDING'] } },
      }),
      prisma.salesChannel.findMany({ select: { id: true, code: true, name: true } }),
      prisma.order.findMany({
        take: 8,
        orderBy: { placedAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          status: true,
          totalAmount: true,
          placedAt: true,
          salesChannel: { select: { name: true, code: true } },
        },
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

    const payload = {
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
    };
    setCached(dashCacheKey, payload, 30_000);
    res.json(payload);
  })
);

// Upload image file for products / categories (stored permanently in PostgreSQL uploaded_media)
adminCatalogueRouter.post(
  '/media/upload',
  requirePermission('products:manage'),
  productImageUploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('Please choose an image file to upload', 400, 'FILE_REQUIRED');
    }
    const saved = await saveUploadedMedia({
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      buffer: req.file.buffer,
    });
    res.status(201).json(saved);
  })
);

adminCatalogueRouter.post(
  '/media/upload-multiple',
  requirePermission('products:manage'),
  productMultiImageUploadMiddleware.array('files', 10),
  asyncHandler(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (files.length === 0) {
      throw new AppError('Please choose at least one image file to upload', 400, 'FILE_REQUIRED');
    }
    const items = await Promise.all(
      files.map((file) =>
        saveUploadedMedia({
          filename: file.originalname,
          mimeType: file.mimetype,
          buffer: file.buffer,
        })
      )
    );
    res.status(201).json({
      items,
      urls: items.map((i) => i.url),
    });
  })
);

// Products CRUD
adminCatalogueRouter.get(
  '/products',
  requirePermission('products:manage'),
  asyncHandler(async (_req, res) => {
    const cacheKey = 'admin-cat:products';
    const cached = getCached<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const products = await prisma.product.findMany({
      select: {
        id: true,
        sku: true,
        name: true,
        slug: true,
        shortDescription: true,
        description: true,
        materialCare: true,
        categoryId: true,
        baseCostPrice: true,
        sellingPrice: true,
        compareAtPrice: true,
        weightGrams: true,
        status: true,
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: true,
        isSampleData: true,
        createdAt: true,
        category: { select: { id: true, name: true } },
        images: {
          select: { id: true, url: true, isPrimary: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
        inventory: { select: { availableQty: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const extraMap = await getProductExtraDetailsMap(products.map((p) => p.id));
    const payload = {
      products: products.map((p) => {
        const extra = extraMap.get(p.id);
        return {
          ...p,
          brand: extra?.brand || '',
          style: extra?.style || '',
          highlights: extra?.highlights || [],
        };
      }),
    };
    setCached(cacheKey, payload, 30_000);
    res.json(payload);
  })
);

const productSchema = z.object({
  sku: z.string().min(2).max(50),
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(180),
  shortDescription: z.string().max(300).optional(),
  description: z.string().min(5),
  materialCare: z.string().max(400).optional(),
  brand: z.string().max(120).optional().nullable(),
  style: z.string().max(200).optional().nullable(),
  highlights: z.union([z.array(z.string()), z.string()]).optional(),
  categoryId: z.string().min(1).optional(),
  categoryName: z.string().trim().min(2).max(80).optional(),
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
  imageUrls: z.array(z.string().min(1)).max(10).optional(),
  initialStock: z.coerce.number().int().min(0).default(20),
  stockQty: z.coerce.number().int().min(0).optional(),
});

function normalizeImageUrls(imageUrls?: string[], imageUrl?: string): string[] {
  const list =
    Array.isArray(imageUrls) && imageUrls.length > 0
      ? imageUrls
      : imageUrl && imageUrl.trim()
        ? [imageUrl.trim()]
        : [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of list) {
    const u = raw.trim();
    if (u && !seen.has(u)) {
      seen.add(u);
      clean.push(u);
    }
  }
  return clean;
}

async function resolveCategoryId(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0] | typeof prisma,
  input: { categoryId?: string; categoryName?: string }
): Promise<string | undefined> {
  const cleanName = input.categoryName?.trim();
  if (cleanName) {
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `cat-${Date.now()}`;

    const existing = await tx.category.findFirst({
      where: {
        OR: [
          { slug },
          { name: { equals: cleanName, mode: 'insensitive' } },
        ],
      },
    });
    if (existing) {
      if (!existing.isActive) {
        await tx.category.update({ where: { id: existing.id }, data: { isActive: true } });
      }
      return existing.id;
    }

    const created = await tx.category.create({
      data: {
        name: cleanName,
        slug,
        isActive: true,
      },
    });
    return created.id;
  }

  return input.categoryId;
}

adminCatalogueRouter.post(
  '/products',
  requirePermission('products:manage'),
  validateBody(productSchema),
  asyncHandler(async (req, res) => {
    const {
      imageUrl,
      imageUrls,
      initialStock,
      stockQty: _ignoredStockQty,
      categoryId,
      categoryName,
      brand,
      style,
      highlights,
      ...data
    } = req.body;
    const defaultLoc = await prisma.inventoryLocation.findFirst({ where: { isDefault: true } });
    if (!defaultLoc) throw new AppError('Default inventory location missing', 500);

    const normalizedImages = normalizeImageUrls(imageUrls, imageUrl);

    const created = await prisma.$transaction(async (tx) => {
      const resolvedCategoryId = await resolveCategoryId(tx, { categoryId, categoryName });
      if (!resolvedCategoryId) {
        throw new AppError('Please specify a product category or type (e.g. Rings, Scrunchies)', 400, 'VALIDATION_ERROR');
      }
      const product = await tx.product.create({
        data: { ...data, categoryId: resolvedCategoryId, isSampleData: false },
      });
      if (normalizedImages.length > 0) {
        await tx.productImage.createMany({
          data: normalizedImages.map((url, idx) => ({
            productId: product.id,
            url,
            altText: product.name,
            sortOrder: idx,
            isPrimary: idx === 0,
          })),
        });
      }
      const inv = await tx.inventory.create({
        data: {
          locationId: defaultLoc.id,
          productId: product.id,
          availableQty: initialStock,
          safetyStock: 0,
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

    await saveProductExtraDetails(created.id, { brand, style, highlights });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PRODUCT_CREATE',
      entityType: 'Product',
      entityId: created.id,
      afterJson: created,
    });

    invalidateCatalogueAndDashboardCache();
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

    const {
      imageUrl,
      imageUrls,
      initialStock: _ignored,
      stockQty,
      categoryId,
      categoryName,
      brand,
      style,
      highlights,
      ...updateData
    } = req.body;
    const resolvedCategoryId =
      categoryName || categoryId
        ? await resolveCategoryId(prisma, { categoryId, categoryName })
        : undefined;

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...updateData,
        ...(resolvedCategoryId ? { categoryId: resolvedCategoryId } : {}),
      },
    });

    if (Array.isArray(imageUrls)) {
      const normalizedImages = normalizeImageUrls(imageUrls);
      await prisma.$transaction(async (tx) => {
        await tx.productImage.deleteMany({ where: { productId: existing.id } });
        if (normalizedImages.length > 0) {
          await tx.productImage.createMany({
            data: normalizedImages.map((url, idx) => ({
              productId: existing.id,
              url,
              altText: updated.name,
              sortOrder: idx,
              isPrimary: idx === 0,
            })),
          });
        }
      });
    } else if (imageUrl) {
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

    await saveProductExtraDetails(updated.id, { brand, style, highlights });

    if (typeof stockQty === 'number' && stockQty >= 0) {
      const existingInv = await prisma.inventory.findFirst({
        where: { productId: existing.id, variantId: null },
      });
      if (existingInv) {
        const delta = stockQty - existingInv.availableQty;
        await prisma.$transaction(async (tx) => {
          await tx.inventory.update({
            where: { id: existingInv.id },
            data: { availableQty: stockQty, safetyStock: 0 },
          });
          if (delta !== 0) {
            await tx.inventoryMovement.create({
              data: {
                inventoryId: existingInv.id,
                type: delta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
                quantityDelta: delta,
                referenceType: 'PRODUCT_UPDATE',
                referenceId: existing.id,
                createdById: req.user!.id,
                note: 'Updated product stock quantity',
              },
            });
          }
        });
      } else {
        const defaultLoc = await prisma.inventoryLocation.findFirst({ where: { isDefault: true } });
        if (defaultLoc) {
          await prisma.$transaction(async (tx) => {
            const inv = await tx.inventory.create({
              data: {
                locationId: defaultLoc.id,
                productId: existing.id,
                availableQty: stockQty,
                safetyStock: 0,
              },
            });
            if (stockQty > 0) {
              await tx.inventoryMovement.create({
                data: {
                  inventoryId: inv.id,
                  type: 'RESTOCK',
                  quantityDelta: stockQty,
                  referenceType: 'PRODUCT_UPDATE',
                  referenceId: existing.id,
                  createdById: req.user!.id,
                  note: 'Set initial product stock quantity',
                },
              });
            }
          });
        }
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

    invalidateCatalogueAndDashboardCache();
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
    invalidateCatalogueAndDashboardCache();
    res.json({ product: updated });
  })
);

adminCatalogueRouter.delete(
  '/products/:id',
  requirePermission('products:manage'),
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing) throw new NotFoundError('Product not found');

    await prisma.$transaction(async (tx) => {
      await tx.cartItem.deleteMany({ where: { productId } });
      await tx.orderItem.updateMany({
        where: { productId },
        data: { productId: null, variantId: null },
      });
      await tx.affiliateLink.updateMany({
        where: { productId },
        data: { productId: null },
      });
      await tx.product.delete({ where: { id: productId } });
    });

    await deleteProductExtraDetails(productId);

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PRODUCT_DELETE',
      entityType: 'Product',
      entityId: existing.id,
      beforeJson: existing,
    });
    invalidateCatalogueAndDashboardCache();
    res.json({ deleted: true, id: existing.id });
  })
);

adminCatalogueRouter.post(
  '/products/:id/stock',
  requirePermission('products:manage'),
  validateBody(
    z.object({
      quantityDelta: z.coerce.number().int().optional(),
      stockQty: z.coerce.number().int().min(0).optional(),
      note: z.string().max(200).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id);
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundError('Product not found');

    const { quantityDelta, stockQty, note } = req.body;
    let inv = await prisma.inventory.findFirst({ where: { productId, variantId: null } });
    if (!inv) {
      inv = await prisma.inventory.findFirst({ where: { productId } });
    }
    if (!inv) {
      const defaultLoc = await prisma.inventoryLocation.findFirst({ where: { isDefault: true } });
      if (!defaultLoc) throw new AppError('Default inventory location missing', 500);
      inv = await prisma.inventory.create({
        data: { locationId: defaultLoc.id, productId, availableQty: 0, safetyStock: 0 },
      });
    }

    const nextQty =
      typeof stockQty === 'number'
        ? stockQty
        : Math.max(0, inv.availableQty + (quantityDelta || 0));
    const delta = nextQty - inv.availableQty;

    const updated = await prisma.$transaction(async (tx) => {
      const rec = await tx.inventory.update({
        where: { id: inv!.id },
        data: { availableQty: nextQty, safetyStock: 0 },
      });
      if (delta !== 0) {
        await tx.inventoryMovement.create({
          data: {
            inventoryId: inv!.id,
            type: delta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
            quantityDelta: delta,
            referenceType: 'QUICK_STOCK_UPDATE',
            referenceId: productId,
            createdById: req.user!.id,
            note: note || 'Quick stock adjustment from catalogue',
          },
        });
      }
      return rec;
    });

    invalidateCatalogueAndDashboardCache();
    res.json({ inventory: updated, availableQty: updated.availableQty });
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
          safetyStock: 0,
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
    invalidateCatalogueAndDashboardCache();
    res.status(201).json({ variant });
  })
);

// Categories CRUD
adminCatalogueRouter.get(
  '/categories',
  requirePermission('categories:manage'),
  asyncHandler(async (_req, res) => {
    const cacheKey = 'admin-cat:categories';
    const cached = getCached<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const rawCategories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { products: true } },
        products: latestCategoryProductQuery(true),
      },
    });
    const categories = rawCategories.map(({ products, ...c }) => ({
      ...c,
      imageUrl: resolveCategoryImage(products, c.imageUrl),
    }));
    const payload = { categories };
    setCached(cacheKey, payload, 30_000);
    res.json(payload);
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
    invalidateCatalogueAndDashboardCache();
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
    invalidateCatalogueAndDashboardCache();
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

    invalidateCatalogueAndDashboardCache();
    res.json({ inventory: updated });
  })
);
