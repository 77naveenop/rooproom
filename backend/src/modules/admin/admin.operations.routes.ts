import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { requirePermission } from '../../common/middleware/auth';
import { recordAudit } from '../../common/audit';
import { AppError, NotFoundError } from '../../common/errors';
import { invalidateCacheByPrefix } from '../../common/cache';

export const adminOperationsRouter = Router();

// Orders Management
adminOperationsRouter.get(
  '/orders',
  requirePermission('orders:manage'),
  asyncHandler(async (req, res) => {
    const { status, channel, q } = req.query as Record<string, string>;
    const orders = await prisma.order.findMany({
      where: {
        ...(status && status !== 'ALL' ? { status: status as any } : {}),
        ...(channel && channel !== 'ALL' ? { salesChannel: { code: channel } } : {}),
        ...(q
          ? {
              OR: [
                { orderNumber: { contains: q, mode: 'insensitive' } },
                { customerName: { contains: q, mode: 'insensitive' } },
                { customerEmail: { contains: q, mode: 'insensitive' } },
                { externalOrderId: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        salesChannel: true,
        items: true,
        payments: true,
        shipments: true,
        returns: true,
      },
      orderBy: { placedAt: 'desc' },
    });
    res.json({ orders });
  })
);

adminOperationsRouter.patch(
  '/orders/:id/status',
  requirePermission('orders:manage'),
  validateBody(
    z.object({
      status: z.enum([
        'PENDING_PAYMENT',
        'PAID',
        'PROCESSING',
        'PACKED',
        'SHIPPED',
        'DELIVERED',
        'CANCELLED',
        'FAILED',
        'RETURNED',
        'REFUNDED',
      ]),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
    if (!order) throw new NotFoundError('Order not found');

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.order.update({
        where: { id: order.id },
        data: { status: req.body.status },
      });

      if (['CANCELLED', 'FAILED', 'RETURNED', 'REFUNDED'].includes(req.body.status)) {
        // Void pending/eligible affiliate commissions on cancelled/returned orders
        await tx.affiliateCommission.updateMany({
          where: { orderId: order.id, status: { in: ['PENDING', 'ELIGIBLE', 'APPROVED'] } },
          data: { status: 'VOIDED' },
        });
      }

      if (req.body.status === 'CANCELLED') {
        const activeRes = await tx.inventoryReservation.findMany({
          where: { orderId: order.id, status: 'ACTIVE' },
        });
        for (const r of activeRes) {
          await tx.inventoryReservation.update({ where: { id: r.id }, data: { status: 'RELEASED' } });
          await tx.inventory.update({
            where: { id: r.inventoryId },
            data: { availableQty: { increment: r.quantity }, reservedQty: { decrement: r.quantity } },
          });
        }
      }
      return next;
    });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'ORDER_STATUS_UPDATE',
      entityType: 'Order',
      entityId: order.id,
      beforeJson: { status: order.status },
      afterJson: { status: updated.status },
    });

    invalidateCacheByPrefix('admin-dash:');
    res.json({ order: updated });
  })
);

adminOperationsRouter.post(
  '/orders/:id/shipment',
  requirePermission('orders:manage'),
  validateBody(
    z.object({
      courierName: z.string().min(2),
      trackingNumber: z.string().min(3),
      trackingUrl: z.string().optional(),
      shippingCost: z.coerce.number().min(0).default(0),
      status: z
        .enum(['LABEL_CREATED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'])
        .default('PICKED_UP'),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
    if (!order) throw new NotFoundError('Order not found');

    const shipment = await prisma.$transaction(async (tx) => {
      const s = await tx.shipment.create({
        data: {
          orderId: order.id,
          courierProvider: 'MANUAL',
          courierName: req.body.courierName,
          trackingNumber: req.body.trackingNumber,
          trackingUrl: req.body.trackingUrl,
          shippingCost: req.body.shippingCost,
          status: req.body.status,
          shippedAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { status: req.body.status === 'DELIVERED' ? 'DELIVERED' : 'SHIPPED' },
      });
      return s;
    });

    res.status(201).json({ shipment });
  })
);

adminOperationsRouter.post(
  '/orders/:id/refund',
  requirePermission('payments:manage'),
  validateBody(
    z.object({
      amount: z.coerce.number().positive(),
      reason: z.string().min(3).max(300),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: { payments: { where: { status: 'PAID' } } },
    });
    if (!order) throw new NotFoundError('Order not found');
    const paidPayment = order.payments[0];
    if (!paidPayment) {
      throw new AppError('No verified paid transaction found to refund', 400, 'NO_PAID_PAYMENT');
    }
    if (req.body.amount > Number(paidPayment.amount)) {
      throw new AppError('Refund amount exceeds captured payment', 400, 'REFUND_EXCEEDS_PAID');
    }

    const refund = await prisma.$transaction(async (tx) => {
      const r = await tx.refund.create({
        data: {
          paymentId: paidPayment.id,
          orderId: order.id,
          amount: req.body.amount,
          reason: req.body.reason,
          processedById: req.user!.id,
        },
      });
      const isFull = req.body.amount >= Number(paidPayment.amount);
      await tx.payment.update({
        where: { id: paidPayment.id },
        data: { status: isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
      });
      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          ...(isFull ? { status: 'REFUNDED' } : {}),
        },
      });
      await tx.affiliateCommission.updateMany({
        where: { orderId: order.id },
        data: { status: 'VOIDED' },
      });
      return r;
    });

    await recordAudit({
      actorUserId: req.user!.id,
      action: 'ORDER_REFUND',
      entityType: 'Refund',
      entityId: refund.id,
      afterJson: refund,
    });

    res.status(201).json({ refund });
  })
);

// Payments Management (never allows faking unverified payment as gateway-verified)
adminOperationsRouter.get(
  '/payments',
  requirePermission('payments:manage'),
  asyncHandler(async (_req, res) => {
    const payments = await prisma.payment.findMany({
      include: {
        order: { select: { orderNumber: true, customerName: true, customerEmail: true } },
        customRequest: { select: { requestNumber: true, customerName: true } },
        refunds: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ payments });
  })
);

adminOperationsRouter.post(
  '/payments/:id/reconcile',
  requirePermission('payments:manage'),
  validateBody(z.object({ note: z.string().min(3).max(300) })),
  asyncHandler(async (req, res) => {
    const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
    if (!payment) throw new NotFoundError('Payment not found');
    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        discrepancyNote: req.body.note,
        reconciledAt: new Date(),
      },
    });
    await recordAudit({
      actorUserId: req.user!.id,
      action: 'PAYMENT_RECONCILE_NOTE',
      entityType: 'Payment',
      entityId: payment.id,
      afterJson: { note: req.body.note },
    });
    res.json({ payment: updated });
  })
);

// Customers
adminOperationsRouter.get(
  '/customers',
  requirePermission('customers:read'),
  asyncHandler(async (_req, res) => {
    const customers = await prisma.user.findMany({
      where: {
        userRoles: { some: { role: { slug: 'customer' } } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        orders: { select: { id: true, totalAmount: true, status: true, placedAt: true } },
        _count: { select: { customRequests: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      customers: customers.map((c) => ({
        ...c,
        orderCount: c.orders.length,
        lifetimeSpend: c.orders
          .filter((o) => !['CANCELLED', 'FAILED'].includes(o.status))
          .reduce((s, o) => s + Number(o.totalAmount), 0),
      })),
    });
  })
);

// Customisation Requests & Quotations
adminOperationsRouter.get(
  '/custom-requests',
  requirePermission('custom_requests:manage'),
  asyncHandler(async (_req, res) => {
    const requests = await prisma.customRequest.findMany({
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

adminOperationsRouter.post(
  '/custom-requests/:id/quote',
  requirePermission('custom_requests:manage'),
  validateBody(
    z.object({
      quotedAmount: z.coerce.number().positive(),
      notes: z.string().max(500).optional(),
      estimatedDeliveryDate: z.string().optional(),
      validDays: z.coerce.number().int().min(1).max(60).default(7),
    })
  ),
  asyncHandler(async (req, res) => {
    const cr = await prisma.customRequest.findUnique({ where: { id: String(req.params.id) } });
    if (!cr) throw new NotFoundError('Custom request not found');

    const validUntil = new Date(Date.now() + req.body.validDays * 86400 * 1000);
    const updated = await prisma.$transaction(async (tx) => {
      await tx.quotation.create({
        data: {
          customRequestId: cr.id,
          quotedAmount: req.body.quotedAmount,
          notes: req.body.notes,
          validUntil,
          status: 'SENT',
          createdById: req.user!.id,
        },
      });
      return tx.customRequest.update({
        where: { id: cr.id },
        data: {
          status: 'QUOTATION_SENT',
          estimatedDeliveryDate: req.body.estimatedDeliveryDate
            ? new Date(req.body.estimatedDeliveryDate)
            : cr.estimatedDeliveryDate,
          adminNotes: req.body.notes ?? cr.adminNotes,
        },
        include: { quotations: true, attachments: true },
      });
    });

    res.status(201).json({ customRequest: updated });
  })
);

adminOperationsRouter.patch(
  '/custom-requests/:id',
  requirePermission('custom_requests:manage'),
  validateBody(
    z.object({
      status: z
        .enum([
          'SUBMITTED',
          'UNDER_REVIEW',
          'QUOTATION_SENT',
          'CUSTOMER_APPROVED',
          'PAYMENT_PENDING',
          'PAID',
          'IN_PRODUCTION',
          'DISPATCHED',
          'COMPLETED',
          'CANCELLED',
        ])
        .optional(),
      adminNotes: z.string().max(1000).optional(),
      estimatedDeliveryDate: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const updated = await prisma.customRequest.update({
      where: { id: String(req.params.id) },
      data: {
        ...(req.body.status ? { status: req.body.status } : {}),
        ...(req.body.adminNotes !== undefined ? { adminNotes: req.body.adminNotes } : {}),
        ...(req.body.estimatedDeliveryDate
          ? { estimatedDeliveryDate: new Date(req.body.estimatedDeliveryDate) }
          : {}),
      },
      include: { quotations: true, attachments: true },
    });
    res.json({ customRequest: updated });
  })
);

// Reviews moderation
adminOperationsRouter.get(
  '/reviews',
  requirePermission('products:manage'),
  asyncHandler(async (_req, res) => {
    const reviews = await prisma.review.findMany({
      include: { product: { select: { name: true } }, user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ reviews });
  })
);

adminOperationsRouter.patch(
  '/reviews/:id',
  requirePermission('products:manage'),
  validateBody(z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']) })),
  asyncHandler(async (req, res) => {
    const review = await prisma.review.update({
      where: { id: String(req.params.id) },
      data: { status: req.body.status },
    });
    res.json({ review });
  })
);

// Reports & Channel Profitability
adminOperationsRouter.get(
  '/reports/summary',
  requirePermission('reports:read'),
  asyncHandler(async (req, res) => {
    const { from, to } = req.query as Record<string, string>;
    const start = from ? new Date(from) : new Date(Date.now() - 30 * 86400 * 1000);
    const end = to ? new Date(to) : new Date();

    const [orders, commissions, inventories, channels] = await Promise.all([
      prisma.order.findMany({
        where: { placedAt: { gte: start, lte: end } },
        include: {
          salesChannel: true,
          items: { include: { product: { include: { category: true } } } },
          refunds: true,
        },
      }),
      prisma.affiliateCommission.findMany({
        where: { createdAt: { gte: start, lte: end }, status: { not: 'VOIDED' } },
      }),
      prisma.inventory.findMany({
        include: { product: { select: { baseCostPrice: true, sellingPrice: true, name: true, sku: true } } },
      }),
      prisma.salesChannel.findMany(),
    ]);

    const validOrders = orders.filter((o) => !['CANCELLED', 'FAILED'].includes(o.status));
    const grossSales = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const refundTotal = orders.reduce(
      (s, o) => s + o.refunds.reduce((rs, r) => rs + Number(r.amount), 0),
      0
    );
    const netRevenue = Math.max(0, grossSales - refundTotal);
    const cogs = validOrders.reduce((s, o) => s + Number(o.costOfGoods), 0);
    const packaging = validOrders.reduce((s, o) => s + Number(o.packagingCost), 0);
    const shipping = validOrders.reduce((s, o) => s + Number(o.shippingCharge), 0);
    const fees = validOrders.reduce(
      (s, o) => s + Number(o.marketplaceFee) + Number(o.gatewayFee),
      0
    );
    const affiliateExpenses = commissions.reduce((s, c) => s + Number(c.commissionAmount), 0);
    const estimatedNetContribution = netRevenue - cogs - packaging - fees - affiliateExpenses;
    const settledAmount = validOrders.reduce(
      (s, o) => s + (o.settledAmount !== null ? Number(o.settledAmount) : 0),
      0
    );

    const inventoryValuation = inventories.reduce(
      (s, i) => s + i.availableQty * Number(i.product.baseCostPrice),
      0
    );

    const channelProfitability = channels.map((ch) => {
      const chOrders = validOrders.filter((o) => o.salesChannelId === ch.id);
      const rev = chOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
      const chCogs = chOrders.reduce((s, o) => s + Number(o.costOfGoods), 0);
      const chFees = chOrders.reduce(
        (s, o) => s + Number(o.marketplaceFee) + Number(o.gatewayFee) + Number(o.packagingCost),
        0
      );
      const settled = chOrders.reduce(
        (s, o) => s + (o.settledAmount !== null ? Number(o.settledAmount) : 0),
        0
      );
      return {
        channelCode: ch.code,
        channelName: ch.name,
        orders: chOrders.length,
        grossRevenue: rev,
        cogs: chCogs,
        feesAndPackaging: chFees,
        estimatedNetContribution: rev - chCogs - chFees,
        actualSettledAmount: settled,
      };
    });

    const categorySalesMap = new Map<string, { category: string; units: number; revenue: number }>();
    for (const o of validOrders) {
      for (const item of o.items) {
        const cat = item.product?.category?.name || 'Uncategorised';
        const cur = categorySalesMap.get(cat) || { category: cat, units: 0, revenue: 0 };
        cur.units += item.quantity;
        cur.revenue += Number(item.lineTotal);
        categorySalesMap.set(cat, cur);
      }
    }

    res.json({
      summary: {
        grossSales,
        refundTotal,
        netRevenue,
        orderCount: validOrders.length,
        averageOrderValue: validOrders.length > 0 ? Math.round(netRevenue / validOrders.length) : 0,
        cogs,
        packaging,
        shipping,
        marketplaceAndGatewayFees: fees,
        affiliateCommissionExpenses: affiliateExpenses,
        estimatedNetContribution,
        actualSettledAmount: settledAmount,
        inventoryValuation,
      },
      channelProfitability,
      categorySales: Array.from(categorySalesMap.values()),
    });
  })
);

adminOperationsRouter.get(
  '/reports/export.csv',
  requirePermission('reports:read'),
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({
      include: { salesChannel: true },
      orderBy: { placedAt: 'desc' },
    });
    const header =
      'order_number,channel,external_order_id,customer,status,payment_status,subtotal,discount,shipping,total,cogs,marketplace_fee,gateway_fee,estimated_contribution,settled_amount,placed_at';
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = orders.map((o) => {
      const est =
        Number(o.totalAmount) -
        Number(o.costOfGoods) -
        Number(o.marketplaceFee) -
        Number(o.gatewayFee) -
        Number(o.packagingCost);
      return [
        esc(o.orderNumber),
        esc(o.salesChannel.name),
        esc(o.externalOrderId || ''),
        esc(o.customerName),
        o.status,
        o.paymentStatus,
        Number(o.subtotal).toFixed(2),
        Number(o.discountAmount).toFixed(2),
        Number(o.shippingCharge).toFixed(2),
        Number(o.totalAmount).toFixed(2),
        Number(o.costOfGoods).toFixed(2),
        Number(o.marketplaceFee).toFixed(2),
        Number(o.gatewayFee).toFixed(2),
        est.toFixed(2),
        o.settledAmount !== null ? Number(o.settledAmount).toFixed(2) : '',
        o.placedAt.toISOString(),
      ].join(',');
    });

    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', 'attachment; filename="rooproom-orders-profitability.csv"');
    res.send([header, ...rows].join('\n'));
  })
);
