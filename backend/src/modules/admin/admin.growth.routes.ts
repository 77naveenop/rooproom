import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { requirePermission } from '../../common/middleware/auth';
import { recordAudit } from '../../common/audit';
import { AppError, NotFoundError } from '../../common/errors';
import * as omnichannelService from '../omnichannel/omnichannel.service';

export const adminGrowthRouter = Router();

// ===================================
// AFFILIATES & CREATORS
// ===================================
adminGrowthRouter.get(
  '/affiliates',
  requirePermission('affiliates:manage'),
  asyncHandler(async (_req, res) => {
    const [affiliates, commissions, payouts] = await Promise.all([
      prisma.affiliate.findMany({
        include: {
          _count: { select: { clicks: true, conversions: true, orders: true } },
          commissions: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.affiliateCommission.findMany({
        include: {
          affiliate: { select: { displayName: true, referralCode: true } },
          order: { select: { orderNumber: true, status: true, totalAmount: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.affiliatePayout.findMany({
        include: { affiliate: { select: { displayName: true, referralCode: true } } },
        orderBy: { paidAt: 'desc' },
      }),
    ]);

    res.json({ affiliates, commissions, payouts });
  })
);

adminGrowthRouter.post(
  '/affiliates',
  requirePermission('affiliates:manage'),
  validateBody(
    z.object({
      displayName: z.string().min(2),
      handle: z.string().min(2),
      platform: z.string().default('Instagram'),
      email: z.string().email(),
      phone: z.string().optional(),
      referralCode: z.string().regex(/^[A-Za-z0-9]{4,16}$/),
      commissionRate: z.coerce.number().min(1).max(50).default(10),
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).default('APPROVED'),
    })
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await prisma.affiliate.create({
      data: {
        ...req.body,
        email: req.body.email.trim().toLowerCase(),
        referralCode: req.body.referralCode.trim().toUpperCase(),
      },
    });
    res.status(201).json({ affiliate });
  })
);

adminGrowthRouter.patch(
  '/affiliates/:id/status',
  requirePermission('affiliates:manage'),
  validateBody(
    z.object({
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']),
      commissionRate: z.coerce.number().min(1).max(50).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await prisma.affiliate.update({
      where: { id: String(req.params.id) },
      data: {
        status: req.body.status,
        ...(req.body.commissionRate !== undefined ? { commissionRate: req.body.commissionRate } : {}),
      },
    });
    res.json({ affiliate });
  })
);

adminGrowthRouter.post(
  '/affiliates/commissions/:id/approve',
  requirePermission('affiliates:manage'),
  asyncHandler(async (req, res) => {
    const comm = await prisma.affiliateCommission.findUnique({
      where: { id: String(req.params.id) },
      include: { order: true },
    });
    if (!comm) throw new NotFoundError('Commission not found');
    if (['CANCELLED', 'FAILED', 'RETURNED', 'REFUNDED'].includes(comm.order.status)) {
      throw new AppError('Cannot approve commission for cancelled/returned order', 400, 'ORDER_INELIGIBLE');
    }

    const updated = await prisma.affiliateCommission.update({
      where: { id: comm.id },
      data: { status: 'APPROVED' },
    });
    res.json({ commission: updated });
  })
);

adminGrowthRouter.post(
  '/affiliates/:id/payout',
  requirePermission('affiliates:manage'),
  validateBody(
    z.object({
      method: z.string().default('UPI'),
      referenceNumber: z.string().min(3),
      notes: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await prisma.affiliate.findUnique({ where: { id: String(req.params.id) } });
    if (!affiliate) throw new NotFoundError('Affiliate not found');

    const approved = await prisma.affiliateCommission.findMany({
      where: { affiliateId: affiliate.id, status: 'APPROVED' },
    });
    if (approved.length === 0) {
      throw new AppError('No approved commissions awaiting payout', 400, 'NO_APPROVED_COMMISSIONS');
    }

    const total = approved.reduce((s, c) => s + Number(c.commissionAmount), 0);

    const payout = await prisma.$transaction(async (tx) => {
      const p = await tx.affiliatePayout.create({
        data: {
          affiliateId: affiliate.id,
          amount: total,
          method: req.body.method,
          referenceNumber: req.body.referenceNumber,
          notes: req.body.notes,
        },
      });
      await tx.affiliateCommission.updateMany({
        where: { id: { in: approved.map((c) => c.id) } },
        data: { status: 'PAID', paidAt: new Date() },
      });
      return p;
    });

    res.status(201).json({ payout });
  })
);

adminGrowthRouter.post(
  '/affiliates/manual-attribution',
  requirePermission('affiliates:manage'),
  validateBody(
    z.object({
      orderId: z.string().min(1),
      affiliateId: z.string().min(1),
      evidenceNote: z.string().min(5).max(300),
    })
  ),
  asyncHandler(async (req, res) => {
    const [order, affiliate] = await Promise.all([
      prisma.order.findUnique({ where: { id: req.body.orderId } }),
      prisma.affiliate.findUnique({ where: { id: req.body.affiliateId } }),
    ]);
    if (!order || !affiliate) throw new NotFoundError('Order or affiliate not found');
    if (['CANCELLED', 'FAILED', 'RETURNED', 'REFUNDED'].includes(order.status)) {
      throw new AppError('Cannot attribute cancelled or returned order', 400, 'INELIGIBLE_ORDER');
    }

    const existingConv = await prisma.affiliateConversion.findUnique({ where: { orderId: order.id } });
    if (existingConv) {
      throw new AppError('Order already has affiliate attribution', 409, 'ALREADY_ATTRIBUTED');
    }

    const net = Math.max(0, Number(order.subtotal) - Number(order.discountAmount));
    const rate = Number(affiliate.commissionRate);
    const commAmount = Math.round(((net * rate) / 100) * 100) / 100;

    const conversion = await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: { affiliateId: affiliate.id, attributionSource: `MANUAL:${affiliate.referralCode}` },
      });
      const conv = await tx.affiliateConversion.create({
        data: {
          affiliateId: affiliate.id,
          orderId: order.id,
          attributionModel: 'MANUAL_EVIDENCE',
          attributedAmount: net,
          status: 'CONFIRMED',
          evidenceNote: req.body.evidenceNote,
        },
      });
      await tx.affiliateCommission.create({
        data: {
          affiliateId: affiliate.id,
          conversionId: conv.id,
          orderId: order.id,
          orderAmount: net,
          commissionRate: rate,
          commissionAmount: commAmount,
          status: 'ELIGIBLE',
          eligibleAt: new Date(),
        },
      });
      return conv;
    });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'AFFILIATE_MANUAL_ATTRIBUTION',
      entityType: 'Order',
      entityId: order.id,
      afterJson: { affiliateId: affiliate.id, evidenceNote: req.body.evidenceNote },
    });

    res.status(201).json({ conversion });
  })
);

// ===================================
// MARKETING & COUPONS
// ===================================
adminGrowthRouter.get(
  '/marketing',
  requirePermission('marketing:manage'),
  asyncHandler(async (_req, res) => {
    const [coupons, campaigns, subscribers] = await Promise.all([
      prisma.coupon.findMany({
        include: { affiliate: { select: { displayName: true, referralCode: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.marketingCampaign.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.newsletterSubscriber.findMany({ orderBy: { subscribedAt: 'desc' } }),
    ]);
    res.json({ coupons, campaigns, subscribers });
  })
);

adminGrowthRouter.post(
  '/coupons',
  requirePermission('marketing:manage'),
  validateBody(
    z.object({
      code: z.string().min(3).max(30),
      description: z.string().max(200).optional(),
      discountType: z.enum(['PERCENT', 'FIXED']),
      discountValue: z.coerce.number().positive(),
      minOrderAmount: z.coerce.number().min(0).optional().nullable(),
      maxDiscount: z.coerce.number().positive().optional().nullable(),
      usageLimit: z.coerce.number().int().positive().optional().nullable(),
      affiliateId: z.string().optional().nullable(),
      isActive: z.boolean().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const coupon = await prisma.coupon.create({
      data: {
        ...req.body,
        code: req.body.code.trim().toUpperCase(),
      },
    });
    res.status(201).json({ coupon });
  })
);

adminGrowthRouter.patch(
  '/coupons/:id',
  requirePermission('marketing:manage'),
  asyncHandler(async (req, res) => {
    const coupon = await prisma.coupon.update({
      where: { id: String(req.params.id) },
      data: { isActive: Boolean(req.body.isActive) },
    });
    res.json({ coupon });
  })
);

// ===================================
// OMNICHANNEL SALES CHANNELS
// ===================================
adminGrowthRouter.get(
  '/channels',
  requirePermission('channels:manage'),
  asyncHandler(async (_req, res) => {
    const [channels, mappings, syncLogs] = await Promise.all([
      prisma.salesChannel.findMany({
        include: {
          accounts: true,
          _count: { select: { productMappings: true, orders: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.channelProductMapping.findMany({
        include: {
          salesChannel: { select: { code: true, name: true } },
          product: { select: { sku: true, name: true, sellingPrice: true } },
          variant: { select: { sku: true, title: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.channelSyncLog.findMany({
        take: 30,
        orderBy: { startedAt: 'desc' },
        include: { salesChannel: { select: { code: true, name: true } } },
      }),
    ]);

    res.json({ channels, mappings, syncLogs });
  })
);

adminGrowthRouter.post(
  '/channels/:code/mappings',
  requirePermission('channels:manage'),
  validateBody(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().optional().nullable(),
      externalListingId: z.string().min(2),
      externalSku: z.string().optional(),
      channelTitle: z.string().optional(),
      channelPrice: z.coerce.number().positive().optional(),
      allocatedStock: z.coerce.number().int().min(0).optional(),
      listingStatus: z.string().default('LISTED'),
    })
  ),
  asyncHandler(async (req, res) => {
    const channel = await prisma.salesChannel.findUnique({ where: { code: String(req.params.code) } });
    if (!channel) throw new NotFoundError('Sales channel not found');

    const existing = await prisma.channelProductMapping.findFirst({
      where: {
        salesChannelId: channel.id,
        productId: req.body.productId,
        variantId: req.body.variantId ?? null,
      },
    });

    const mapping = existing
      ? await prisma.channelProductMapping.update({
          where: { id: existing.id },
          data: {
            externalListingId: req.body.externalListingId,
            externalSku: req.body.externalSku,
            channelTitle: req.body.channelTitle,
            channelPrice: req.body.channelPrice,
            allocatedStock: req.body.allocatedStock,
            listingStatus: req.body.listingStatus,
          },
        })
      : await prisma.channelProductMapping.create({
          data: {
            salesChannelId: channel.id,
            productId: req.body.productId,
            variantId: req.body.variantId ?? null,
            externalListingId: req.body.externalListingId,
            externalSku: req.body.externalSku,
            channelTitle: req.body.channelTitle,
            channelPrice: req.body.channelPrice,
            allocatedStock: req.body.allocatedStock,
            listingStatus: req.body.listingStatus,
          },
        });

    res.status(201).json({ mapping });
  })
);

adminGrowthRouter.get(
  '/channels/:code/export-products.csv',
  requirePermission('channels:manage'),
  asyncHandler(async (req, res) => {
    const csv = await omnichannelService.exportChannelProductsCsv(String(req.params.code));
    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', `attachment; filename="rooproom-${String(req.params.code)}-catalogue.csv"`);
    res.send(csv);
  })
);

adminGrowthRouter.post(
  '/channels/:code/import-orders.csv',
  requirePermission('channels:manage'),
  validateBody(z.object({ csvText: z.string().min(5) })),
  asyncHandler(async (req, res) => {
    const rawRows = omnichannelService.parseCsvRows(req.body.csvText);
    const parsedRows = rawRows.map((r) => ({
      externalOrderId: r.external_order_id || r.externalOrderId || '',
      customerName: r.customer_name || r.customerName || 'Marketplace Buyer',
      customerEmail: r.customer_email || r.customerEmail,
      customerPhone: r.customer_phone || r.customerPhone,
      sku: r.sku || '',
      quantity: Number(r.quantity || 1),
      unitPrice: Number(r.unit_price || r.unitPrice || 0),
      marketplaceFee: r.marketplace_fee ? Number(r.marketplace_fee) : undefined,
      shippingCharge: r.shipping_charge ? Number(r.shipping_charge) : 0,
      paymentStatus: (r.payment_status === 'PAID' ? 'PAID' : 'PENDING') as 'PAID' | 'PENDING',
    }));

    const summary = await omnichannelService.importChannelOrders(
      String(req.params.code),
      parsedRows,
      req.user!.id
    );
    res.status(201).json(summary);
  })
);

adminGrowthRouter.post(
  '/channels/:code/manual-order',
  requirePermission('channels:manage'),
  validateBody(
    z.object({
      externalOrderId: z.string().min(2),
      customerName: z.string().min(2),
      sku: z.string().min(2),
      quantity: z.coerce.number().int().min(1),
      unitPrice: z.coerce.number().positive(),
      marketplaceFee: z.coerce.number().min(0).optional(),
      paymentStatus: z.enum(['PENDING', 'PAID']).default('PENDING'),
    })
  ),
  asyncHandler(async (req, res) => {
    const summary = await omnichannelService.importChannelOrders(
      String(req.params.code),
      [req.body],
      req.user!.id
    );
    if (summary.errors.length > 0) {
      throw new AppError(summary.errors[0].reason, 400, 'ORDER_IMPORT_ERROR');
    }
    res.status(201).json(summary);
  })
);

adminGrowthRouter.post(
  '/channels/:code/sync',
  requirePermission('channels:manage'),
  asyncHandler(async (req, res) => {
    const result = await omnichannelService.runChannelSyncCheck(String(req.params.code));
    res.json(result);
  })
);

// ===================================
// NOTIFICATIONS, SETTINGS & STAFF RBAC
// ===================================
adminGrowthRouter.get(
  '/notifications',
  asyncHandler(async (_req, res) => {
    const notifications = await prisma.notification.findMany({
      where: { audience: 'ADMIN' },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    res.json({ notifications });
  })
);

adminGrowthRouter.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.update({
      where: { id: String(req.params.id) },
      data: { isRead: true },
    });
    res.json({ notification });
  })
);

adminGrowthRouter.get(
  '/settings',
  requirePermission('settings:manage'),
  asyncHandler(async (_req, res) => {
    const settings = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    res.json({ settings });
  })
);

adminGrowthRouter.patch(
  '/settings',
  requirePermission('settings:manage'),
  validateBody(
    z.object({
      updates: z.array(z.object({ key: z.string().min(2), valueJson: z.any(), group: z.string().optional() })),
    })
  ),
  asyncHandler(async (req, res) => {
    for (const u of req.body.updates) {
      await prisma.setting.upsert({
        where: { key: u.key },
        update: { valueJson: u.valueJson as Prisma.InputJsonValue },
        create: {
          key: u.key,
          valueJson: u.valueJson as Prisma.InputJsonValue,
          group: u.group || 'general',
        },
      });
    }
    await recordAudit({
      actorUserId: req.user!.id,
      action: 'SETTINGS_UPDATE',
      entityType: 'Setting',
      entityId: 'bulk',
      afterJson: req.body.updates,
    });
    const settings = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    res.json({ settings });
  })
);

adminGrowthRouter.get(
  '/staff',
  requirePermission('staff:manage'),
  asyncHandler(async (_req, res) => {
    const [staff, roles, auditLogs] = await Promise.all([
      prisma.user.findMany({
        where: { userRoles: { some: { role: { slug: { not: 'customer' } } } } },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          userRoles: { include: { role: true } },
        },
      }),
      prisma.role.findMany({ include: { rolePermissions: { include: { permission: true } } } }),
      prisma.auditLog.findMany({
        take: 40,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { name: true, email: true } } },
      }),
    ]);
    res.json({ staff, roles, auditLogs });
  })
);

adminGrowthRouter.post(
  '/staff',
  requirePermission('staff:manage'),
  validateBody(
    z.object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(8),
      roleId: z.string().min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const email = req.body.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: req.body.name, email, passwordHash, emailVerified: true },
      });
      await tx.userRole.create({
        data: { userId: user.id, roleId: req.body.roleId },
      });
      return user;
    });
    res.status(201).json({
      staff: { id: created.id, name: created.name, email: created.email },
    });
  })
);
