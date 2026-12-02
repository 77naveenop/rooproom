import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { prisma } from '../../config/prisma';
import { optionalAuth, requireAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { uploadMiddleware } from '../../common/storage';
import { AppError, NotFoundError } from '../../common/errors';

export const customisationsRouter = Router();

const standardCustomOptions = {
  baseItems: [
    { id: 'scrunchie-satin', name: 'Custom Satin Scrunchie', basePrice: 229, productSku: 'RR-SCR-001' },
    { id: 'matching-duo', name: 'Matching Hair Band & Scrunchie Duo', basePrice: 549, productSku: 'RR-BND-007' },
    { id: 'personalised-gift-set', name: 'Personalised 3-Piece Gift Set', basePrice: 899, productSku: 'RR-SET-015' },
  ],
  fabrics: [
    { id: 'mulberry-satin', name: 'Mulberry Satin', addonPrice: 0 },
    { id: 'raw-silk', name: 'Handloom Raw Silk', addonPrice: 80 },
    { id: 'banarasi-brocade', name: 'Banarasi Zari Brocade', addonPrice: 120 },
    { id: 'cambric-cotton', name: 'Jaipur Block Cotton', addonPrice: 40 },
  ],
  colours: [
    { name: 'Warm Ivory', hex: '#F8F5F0' },
    { name: 'Dusty Rose', hex: '#D8B7B0' },
    { name: 'Terracotta Brown', hex: '#8B6255' },
    { name: 'Champagne Gold', hex: '#D3B77D' },
    { name: 'Deep Espresso', hex: '#352D2B' },
    { name: 'Soft Sand', hex: '#EAE2D8' },
  ],
  embellishments: [
    { id: 'none', name: 'Clean Minimal Finish', addonPrice: 0 },
    { id: 'pearl-trim', name: 'Hand-stitched Pearl Edge', addonPrice: 90 },
    { id: 'gold-charm', name: 'Initial Champagne Charm', addonPrice: 70 },
    { id: 'festive-packaging', name: 'Keepsake Box & Handwritten Note', addonPrice: 60 },
  ],
};

customisationsRouter.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const products = await prisma.product.findMany({
      where: {
        sku: { in: standardCustomOptions.baseItems.map((i) => i.productSku) },
        status: 'ACTIVE',
      },
      select: { id: true, sku: true, name: true, slug: true },
    });

    const baseItems = standardCustomOptions.baseItems.map((item) => {
      const prod = products.find((p) => p.sku === item.productSku);
      return {
        ...item,
        productId: prod?.id || null,
      };
    });

    res.json({
      ...standardCustomOptions,
      baseItems,
    });
  })
);

const customRequestSchema = z.object({
  customerName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: z.string().min(8).max(16),
  productType: z.string().min(2).max(100),
  preferredColour: z.string().min(2).max(100),
  fabricPreference: z.string().min(2).max(100),
  designPreference: z.string().min(2).max(200),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  occasion: z.string().max(120).optional(),
  budgetRange: z.string().max(80).optional(),
  notes: z.string().max(1500).optional(),
});

customisationsRouter.post(
  '/requests',
  optionalAuth,
  uploadMiddleware.array('attachments', 3),
  asyncHandler(async (req, res) => {
    const parsed = customRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.error.flatten());
    }

    const requestNumber = `CR-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const files = (req.files as Express.Multer.File[]) || [];

    const created = await prisma.$transaction(async (tx) => {
      const cr = await tx.customRequest.create({
        data: {
          requestNumber,
          userId: req.user?.id ?? null,
          ...parsed.data,
          status: 'SUBMITTED',
        },
      });

      for (const f of files) {
        await tx.customRequestAttachment.create({
          data: {
            customRequestId: cr.id,
            fileName: f.originalname,
            fileUrl: `/uploads/${f.filename}`,
            mimeType: f.mimetype,
            sizeBytes: f.size,
          },
        });
      }

      await tx.notification.create({
        data: {
          audience: 'ADMIN',
          title: `New Custom Request ${requestNumber}`,
          message: `${parsed.data.customerName} requested ${parsed.data.quantity}x ${parsed.data.productType}`,
          type: 'CUSTOM_REQUEST',
          link: '/admin/custom-requests',
        },
      });

      return tx.customRequest.findUnique({
        where: { id: cr.id },
        include: { attachments: true, quotations: true },
      });
    });

    res.status(201).json({ customRequest: created });
  })
);

customisationsRouter.get(
  '/requests/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const requests = await prisma.customRequest.findMany({
      where: {
        OR: [{ userId: req.user!.id }, { email: req.user!.email }],
      },
      include: {
        attachments: true,
        quotations: { orderBy: { createdAt: 'desc' } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ requests });
  })
);

customisationsRouter.post(
  '/requests/:id/approve',
  requireAuth,
  asyncHandler(async (req, res) => {
    const cr = await prisma.customRequest.findFirst({
      where: {
        id: String(req.params.id),
        OR: [{ userId: req.user!.id }, { email: req.user!.email }],
      },
      include: { quotations: { orderBy: { createdAt: 'desc' } } },
    });

    if (!cr) throw new NotFoundError('Customisation request not found');
    const latestQuote = cr.quotations[0];
    if (!latestQuote) {
      throw new AppError('No quotation available to approve yet', 400, 'NO_QUOTATION');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: latestQuote.id },
        data: { status: 'APPROVED' },
      });
      return tx.customRequest.update({
        where: { id: cr.id },
        data: { status: 'PAYMENT_PENDING' },
        include: { quotations: true, attachments: true },
      });
    });

    res.json({ customRequest: updated });
  })
);
