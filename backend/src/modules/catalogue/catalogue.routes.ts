import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { NotFoundError } from '../../common/errors';
import { env } from '../../config/env';
import { getCached, setCached } from '../../common/cache';
import { getUploadedMediaById } from '../../common/media';
import { getProductExtraDetails } from '../../common/productDetails';

export const catalogueRouter = Router();

function serializeProduct(product: any) {
  const variants = (product.variants || []).map((v: any) => {
    const invRecords = product.inventory?.filter((i: any) => i.variantId === v.id) || [];
    const availableStock = invRecords.reduce(
      (sum: number, i: any) => sum + Math.max(0, i.availableQty),
      0
    );
    return {
      id: v.id,
      sku: v.sku,
      title: v.title,
      colorName: v.colorName,
      colorHex: v.colorHex,
      size: v.size,
      pattern: v.pattern,
      sellingPrice: Number(v.sellingPrice ?? product.sellingPrice),
      mrp: v.mrp ? Number(v.mrp) : product.mrp ? Number(product.mrp) : null,
      availableStock,
    };
  });

  const totalStock =
    variants.length > 0
      ? variants.reduce((sum: number, v: any) => sum + v.availableStock, 0)
      : (product.inventory || []).reduce(
          (sum: number, i: any) => sum + Math.max(0, i.availableQty),
          0
        );

  const sellingPrice = Number(product.sellingPrice);
  const compareAt = product.compareAtPrice ? Number(product.compareAtPrice) : null;
  const discountPercent =
    compareAt && compareAt > sellingPrice
      ? Math.round(((compareAt - sellingPrice) / compareAt) * 100)
      : 0;

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    slug: product.slug,
    shortDescription: product.shortDescription,
    description: product.description,
    materialCare: product.materialCare,
    category: product.category
      ? { id: product.category.id, name: product.category.name, slug: product.category.slug }
      : null,
    sellingPrice,
    mrp: product.mrp ? Number(product.mrp) : null,
    compareAtPrice: compareAt,
    discountPercent,
    taxRate: Number(product.taxRate),
    weightGrams: product.weightGrams,
    tags: product.tags,
    isFeatured: product.isFeatured,
    isNewArrival: product.isNewArrival,
    isBestSeller: product.isBestSeller,
    isSampleData: product.isSampleData,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    images: (product.images || []).sort((a: any, b: any) => a.sortOrder - b.sortOrder),
    variants,
    totalStock,
    inStock: totalStock > 0,
  };
}

catalogueRouter.get(
  '/media/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) throw new NotFoundError('Media not found');
    const etag = `"${id}"`;
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    const media = await getUploadedMediaById(id);
    if (!media) {
      throw new NotFoundError('Media not found');
    }
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', etag);
    res.send(media.data);
  })
);

const productSummarySelect = {
  id: true,
  sku: true,
  name: true,
  slug: true,
  shortDescription: true,
  sellingPrice: true,
  mrp: true,
  compareAtPrice: true,
  taxRate: true,
  weightGrams: true,
  tags: true,
  isFeatured: true,
  isNewArrival: true,
  isBestSeller: true,
  isSampleData: true,
  createdAt: true,
  category: { select: { id: true, name: true, slug: true } },
  images: {
    select: { id: true, url: true, altText: true, sortOrder: true, isPrimary: true },
    orderBy: { sortOrder: 'asc' as const },
  },
  variants: {
    where: { isActive: true },
    select: {
      id: true,
      sku: true,
      title: true,
      colorName: true,
      colorHex: true,
      size: true,
      pattern: true,
      sellingPrice: true,
      mrp: true,
    },
  },
  inventory: {
    select: { variantId: true, availableQty: true },
  },
};

const nonPlaceholderImageWhere = {
  AND: [{ url: { not: '' } }, { url: { not: '/images/placeholder.svg' } }],
};

export function latestCategoryProductQuery(includeDrafts = false) {
  return {
    where: {
      status: includeDrafts ? ({ not: 'ARCHIVED' } as const) : ('ACTIVE' as const),
      images: { some: nonPlaceholderImageWhere },
    },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: {
      images: {
        where: nonPlaceholderImageWhere,
        orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }],
        take: 1,
        select: { url: true },
      },
    },
  };
}

export function resolveCategoryImage(
  products: Array<{ images: Array<{ url: string }> }> | undefined,
  fallbackUrl: string | null
) {
  return products?.[0]?.images?.[0]?.url || fallbackUrl;
}

async function fetchActiveCategories() {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageUrl: true,
      _count: { select: { products: { where: { status: 'ACTIVE' } } } },
      products: latestCategoryProductQuery(false),
    },
  });

  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: resolveCategoryImage(c.products, c.imageUrl),
    productCount: c._count.products,
  }));
}

catalogueRouter.get(
  '/home',
  asyncHandler(async (_req, res) => {
    const cacheKey = 'catalogue:home';
    const cached = getCached<any>(cacheKey);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    if (cached) {
      res.json(cached);
      return;
    }

    const [categories, activeProducts] = await Promise.all([
      fetchActiveCategories(),
      prisma.product.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 24,
        select: productSummarySelect,
      }),
    ]);

    const featured = activeProducts.slice(0, 8);
    const newArrivalsRaw = activeProducts.filter((p) => p.isNewArrival).slice(0, 8);
    const bestSellersRaw = activeProducts
      .filter((p) => p.isBestSeller)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, 8);

    const newArrivals = newArrivalsRaw.length > 0 ? newArrivalsRaw : featured;
    const bestSellers = bestSellersRaw.length > 0 ? bestSellersRaw : featured;

    const payload = {
      categories,
      newArrivals: newArrivals.map(serializeProduct),
      bestSellers: bestSellers.map(serializeProduct),
      featured: featured.map(serializeProduct),
    };
    setCached(cacheKey, payload, 60_000);
    res.json(payload);
  })
);

catalogueRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const cacheKey = 'catalogue:categories';
    const cached = getCached<any>(cacheKey);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    if (cached) {
      res.json(cached);
      return;
    }

    const categories = await fetchActiveCategories();
    const payload = { categories };
    setCached(cacheKey, payload, 60_000);
    res.json(payload);
  })
);

catalogueRouter.get(
  '/products',
  asyncHandler(async (req, res) => {
    const cacheKey = `catalogue:products:${req.originalUrl}`;
    const cached = getCached<any>(cacheKey);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    if (cached) {
      res.json(cached);
      return;
    }

    const {
      q,
      category,
      minPrice,
      maxPrice,
      color,
      inStock,
      sort = 'newest',
      page = '1',
      limit = '12',
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(48, Math.max(1, Number(limit) || 12));

    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE',
    };

    if (q && q.trim()) {
      const term = q.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { shortDescription: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
        { tags: { has: term.toLowerCase() } },
      ];
    }

    if (category && category !== 'all') {
      where.category = { slug: category };
    }

    if (minPrice || maxPrice) {
      where.sellingPrice = {};
      if (minPrice) where.sellingPrice.gte = Number(minPrice);
      if (maxPrice) where.sellingPrice.lte = Number(maxPrice);
    }

    if (color && color.trim()) {
      where.variants = {
        some: {
          colorName: { contains: color.trim(), mode: 'insensitive' },
          isActive: true,
        },
      };
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { sellingPrice: 'asc' };
    else if (sort === 'price_desc') orderBy = { sellingPrice: 'desc' };
    else if (sort === 'best_selling') orderBy = { isBestSeller: 'desc' };
    else if (sort === 'popular') orderBy = { isFeatured: 'desc' };

    const allMatches = await prisma.product.findMany({
      where,
      orderBy,
      select: productSummarySelect,
    });

    let serialized = allMatches.map(serializeProduct);
    if (inStock === 'true') {
      serialized = serialized.filter((p) => p.inStock);
    }

    const total = serialized.length;
    const items = serialized.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    const availableColors = Array.from(
      new Set(
        allMatches.flatMap((p) => p.variants.map((v) => v.colorName)).filter(Boolean)
      )
    );

    const payload = {
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
      facets: { colors: availableColors },
    };
    setCached(cacheKey, payload, 60_000);
    res.json(payload);
  })
);

catalogueRouter.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const cacheKey = `catalogue:detail:${slug}`;
    const cached = getCached<any>(cacheKey);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    if (cached) {
      res.json(cached);
      return;
    }

    const product = await prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      include: {
        category: true,
        images: true,
        variants: { where: { isActive: true } },
        inventory: true,
        reviews: {
          where: { status: 'APPROVED' },
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!product) {
      throw new NotFoundError('Product not found');
    }

    const [related, extraDetails] = await Promise.all([
      prisma.product.findMany({
        where: {
          status: 'ACTIVE',
          categoryId: product.categoryId,
          id: { not: product.id },
        },
        take: 4,
        select: productSummarySelect,
      }),
      getProductExtraDetails(product.id),
    ]);

    const payload = {
      product: {
        ...serializeProduct(product),
        brand: extraDetails.brand,
        style: extraDetails.style,
        highlights: extraDetails.highlights,
        reviews: product.reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          authorName: r.user.name,
          createdAt: r.createdAt,
        })),
      },
      related: related.map(serializeProduct),
    };
    setCached(cacheKey, payload, 60_000);
    res.json(payload);
  })
);

catalogueRouter.post(
  '/pincode-check',
  validateBody(z.object({ pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian PIN code') })),
  asyncHandler(async (req, res) => {
    const { pincode } = req.body;
    const firstDigit = Number(pincode[0]);
    const estimatedDays = firstDigit <= 4 ? '2–4 business days' : '3–6 business days';
    res.json({
      serviceable: true,
      pincode,
      estimatedDelivery: estimatedDays,
      codAvailable: true,
      freeShippingAbove: 799,
      standardShippingFee: 69,
    });
  })
);

catalogueRouter.post(
  '/newsletter',
  validateBody(z.object({ email: z.string().email(), source: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const email = req.body.email.trim().toLowerCase();
    await prisma.newsletterSubscriber.upsert({
      where: { email },
      update: {},
      create: { email, source: req.body.source || 'homepage' },
    });
    res.status(201).json({ message: 'Thank you for joining the ROOPROOM journal.' });
  })
);

catalogueRouter.get(
  '/sitemap.xml',
  asyncHandler(async (_req, res) => {
    const [products, categories] = await Promise.all([
      prisma.product.findMany({ where: { status: 'ACTIVE' }, select: { slug: true, updatedAt: true } }),
      prisma.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    ]);

    const base = env.frontendUrl.replace(/\/$/, '');
    const staticUrls = ['', '/shop', '/collections', '/customise', '/our-story', '/affiliate'];
    const urls = [
      ...staticUrls.map((u) => `<url><loc>${base}${u}</loc></url>`),
      ...categories.map((c) => `<url><loc>${base}/shop?category=${c.slug}</loc></url>`),
      ...products.map(
        (p) => `<url><loc>${base}/products/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod></url>`
      ),
    ];

    res.header('Content-Type', 'application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  })
);

catalogueRouter.get(
  '/feeds/meta.csv',
  asyncHandler(async (_req, res) => {
    const products = await prisma.product.findMany({
      where: { status: 'ACTIVE' },
      include: { category: true, images: true, inventory: true },
    });

    const base = env.frontendUrl.replace(/\/$/, '');
    const header = 'id,title,description,availability,condition,price,link,image_link,brand,product_type';
    const rows = products.map((p) => {
      const stock = p.inventory.reduce((s, i) => s + Math.max(0, i.availableQty), 0);
      const img = p.images.find((i) => i.isPrimary)?.url || p.images[0]?.url || '';
      const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
      return [
        esc(p.sku),
        esc(p.name),
        esc(p.shortDescription || p.description),
        stock > 0 ? 'in stock' : 'out of stock',
        'new',
        `${Number(p.sellingPrice).toFixed(2)} INR`,
        esc(`${base}/products/${p.slug}`),
        esc(img.startsWith('http') ? img : `${base}${img}`),
        'ROOPROOM',
        esc(p.category.name),
      ].join(',');
    });

    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', 'attachment; filename="rooproom-meta-catalog-feed.csv"');
    res.send([header, ...rows].join('\n'));
  })
);
