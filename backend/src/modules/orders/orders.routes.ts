import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import * as ordersService from './orders.service';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../common/errors';

export const ordersRouter = Router();

const checkoutSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(8).max(16),
  shippingAddress: z.object({
    line1: z.string().min(4),
    line2: z.string().optional(),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian PIN code required'),
    country: z.string().default('India'),
  }),
  notes: z.string().max(500).optional(),
  affiliateCode: z.string().optional(),
  utm: z.record(z.string()).optional(),
});

ordersRouter.post(
  '/checkout',
  optionalAuth,
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const sessionToken =
      typeof req.headers['x-cart-session'] === 'string' && req.headers['x-cart-session'].length >= 8
        ? req.headers['x-cart-session']
        : '';

    const order = await ordersService.checkoutOrder({
      userId: req.user?.id,
      sessionToken,
      ...req.body,
    });

    res.status(201).json({ order });
  })
);

ordersRouter.get(
  '/:orderNumber',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const order = await ordersService.getOrderByNumber(String(req.params.orderNumber), req.user?.id);
    res.json({ order });
  })
);

ordersRouter.post(
  '/:orderNumber/return',
  requireAuth,
  validateBody(z.object({ reason: z.string().min(5).max(500) })),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findFirst({
      where: { orderNumber: String(req.params.orderNumber), userId: req.user!.id },
    });
    if (!order) throw new NotFoundError('Order not found');
    if (order.status !== 'DELIVERED') {
      throw new AppError('Returns can only be requested after order delivery', 400, 'INVALID_ORDER_STATE');
    }

    const ret = await prisma.return.create({
      data: {
        orderId: order.id,
        userId: req.user!.id,
        reason: req.body.reason,
        refundAmount: order.totalAmount,
      },
    });
    res.status(201).json({ returnRequest: ret });
  })
);
