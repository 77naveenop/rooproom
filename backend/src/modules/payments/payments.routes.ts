import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { optionalAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors';

export const paymentsRouter = Router();

function verifyRazorpaySignature(payload: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
  } catch {
    return false;
  }
}

export async function processVerifiedPaymentWebhook(eventBody: any) {
  const gatewayOrderId: string | undefined = eventBody?.payload?.payment?.entity?.order_id;
  const gatewayPaymentId: string | undefined = eventBody?.payload?.payment?.entity?.id;
  const method: string = eventBody?.payload?.payment?.entity?.method || 'upi';
  const amountPaise: number | undefined = eventBody?.payload?.payment?.entity?.amount;

  if (!gatewayOrderId || !gatewayPaymentId) {
    throw new AppError('Malformed payment webhook payload', 400, 'INVALID_WEBHOOK_PAYLOAD');
  }

  const payment = await prisma.payment.findUnique({
    where: { gatewayOrderId },
    include: {
      order: { include: { affiliate: true } },
      customRequest: true,
    },
  });

  if (!payment) {
    throw new NotFoundError(`Payment record not found for gatewayOrderId ${gatewayOrderId}`);
  }

  // Idempotency check
  if (payment.status === 'PAID' && payment.isWebhookVerified) {
    return { idempotent: true, paymentId: payment.id, status: payment.status };
  }

  const expectedPaise = Math.round(Number(payment.amount) * 100);
  if (typeof amountPaise === 'number' && amountPaise !== expectedPaise) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'DISCREPANCY',
        discrepancyNote: `Amount mismatch: expected ${expectedPaise} paise, got ${amountPaise}`,
        rawPayloadJson: eventBody as Prisma.InputJsonValue,
      },
    });
    throw new AppError('Payment amount discrepancy detected', 400, 'PAYMENT_AMOUNT_MISMATCH');
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        gatewayPaymentId,
        method,
        status: 'PAID',
        isWebhookVerified: true,
        reconciledAt: new Date(),
        rawPayloadJson: eventBody as Prisma.InputJsonValue,
      },
    });

    if (payment.orderId && payment.order) {
      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          status: 'PAID',
          paymentStatus: 'PAID',
          gatewayFee: Math.round(Number(payment.amount) * 0.02 * 100) / 100,
        },
      });

      // Commit active inventory reservations to permanent sale
      const reservations = await tx.inventoryReservation.findMany({
        where: { orderId: payment.orderId, status: 'ACTIVE' },
      });

      for (const r of reservations) {
        await tx.inventoryReservation.update({
          where: { id: r.id },
          data: { status: 'COMMITTED' },
        });
        await tx.inventory.update({
          where: { id: r.inventoryId },
          data: { reservedQty: { decrement: r.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            inventoryId: r.inventoryId,
            type: 'SALE',
            quantityDelta: 0,
            referenceType: 'ORDER_PAID',
            referenceId: payment.orderId,
            note: `Payment verified (${gatewayPaymentId}); committed reservation`,
          },
        });
      }

      // Create affiliate conversion & commission if order has an approved affiliate
      if (payment.order.affiliateId && payment.order.affiliate) {
        const existingConv = await tx.affiliateConversion.findUnique({
          where: { orderId: payment.orderId },
        });
        if (!existingConv) {
          const orderNet = Math.max(0, Number(payment.order.subtotal) - Number(payment.order.discountAmount));
          const rate = Number(payment.order.affiliate.commissionRate);
          const commissionAmt = Math.round(((orderNet * rate) / 100) * 100) / 100;

          const conv = await tx.affiliateConversion.create({
            data: {
              affiliateId: payment.order.affiliateId,
              orderId: payment.orderId,
              attributionModel: 'LAST_CLICK',
              attributedAmount: orderNet,
              status: 'CONFIRMED',
              evidenceNote: payment.order.attributionSource || 'First-party referral',
            },
          });

          const holdDaysSetting = await tx.setting.findUnique({ where: { key: 'affiliate.settlementHoldingDays' } });
          const holdDays = Number(holdDaysSetting?.valueJson ?? 7);
          const eligibleAt = new Date(Date.now() + holdDays * 86400 * 1000);

          await tx.affiliateCommission.create({
            data: {
              affiliateId: payment.order.affiliateId,
              conversionId: conv.id,
              orderId: payment.orderId,
              orderAmount: orderNet,
              commissionRate: rate,
              commissionAmount: commissionAmt,
              status: 'PENDING',
              eligibleAt,
            },
          });
        }
      }

      await tx.notification.create({
        data: {
          audience: 'ADMIN',
          title: `New Paid Order ${payment.order.orderNumber}`,
          message: `${payment.order.customerName} paid ₹${Number(payment.amount)} via ${method.toUpperCase()}`,
          type: 'ORDER',
          link: '/admin/orders',
        },
      });
    }

    if (payment.customRequestId) {
      await tx.customRequest.update({
        where: { id: payment.customRequestId },
        data: { status: 'PAID' },
      });
      await tx.notification.create({
        data: {
          audience: 'ADMIN',
          title: 'Customisation Payment Received',
          message: `Payment verified for custom request ${payment.customRequest?.requestNumber || payment.customRequestId}`,
          type: 'CUSTOM_REQUEST',
          link: '/admin/custom-requests',
        },
      });
    }

    return updatedPayment;
  }, { maxWait: 10000, timeout: 30000 });

  return { idempotent: false, paymentId: result.id, status: result.status };
}

paymentsRouter.post(
  '/create-intent',
  optionalAuth,
  validateBody(
    z.object({
      orderNumber: z.string().optional(),
      customRequestId: z.string().optional(),
      method: z.enum(['upi', 'card', 'netbanking', 'wallet']).default('upi'),
    })
  ),
  asyncHandler(async (req, res) => {
    const { orderNumber, customRequestId, method } = req.body;
    if (!orderNumber && !customRequestId) {
      throw new AppError('Either orderNumber or customRequestId is required', 400, 'MISSING_REFERENCE');
    }

    let amount = 0;
    let orderId: string | undefined;
    let resolvedCustomRequestId: string | undefined;

    if (orderNumber) {
      const order = await prisma.order.findUnique({ where: { orderNumber } });
      if (!order) throw new NotFoundError('Order not found');
      if (order.paymentStatus === 'PAID') {
        throw new AppError('Order is already paid', 400, 'ALREADY_PAID');
      }
      amount = Number(order.totalAmount);
      orderId = order.id;
    } else if (customRequestId) {
      const cr = await prisma.customRequest.findUnique({
        where: { id: customRequestId },
        include: { quotations: { where: { status: 'APPROVED' }, orderBy: { createdAt: 'desc' } } },
      });
      if (!cr || cr.quotations.length === 0) {
        throw new AppError('Approved quotation not found for this custom request', 400, 'NO_APPROVED_QUOTE');
      }
      amount = Number(cr.quotations[0].quotedAmount);
      resolvedCustomRequestId = cr.id;
    }

    let gatewayOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    let gatewayName = 'razorpay_sandbox';

    if (env.paymentMode === 'live') {
      if (!env.razorpayKeyId || !env.razorpayKeySecret) {
        throw new AppError(
          'Live payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
          503,
          'GATEWAY_NOT_CONFIGURED'
        );
      }

      const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(amount * 100),
          currency: 'INR',
          receipt: orderNumber || customRequestId,
        }),
      });

      if (!rzpRes.ok) {
        const errText = await rzpRes.text().catch(() => '');
        throw new AppError(
          `Razorpay order creation failed (${rzpRes.status}): ${errText.slice(0, 140)}`,
          502,
          'GATEWAY_ORDER_FAILED'
        );
      }

      const rzpOrder = (await rzpRes.json()) as { id: string };
      gatewayOrderId = rzpOrder.id;
      gatewayName = 'razorpay';
    }

    const payment = await prisma.payment.create({
      data: {
        orderId,
        customRequestId: resolvedCustomRequestId,
        gateway: gatewayName,
        gatewayOrderId,
        method,
        amount,
        currency: 'INR',
        status: 'PENDING',
        isWebhookVerified: false,
      },
    });

    res.status(201).json({
      paymentMode: env.paymentMode,
      gateway: payment.gateway,
      gatewayOrderId: payment.gatewayOrderId,
      razorpayKeyId: env.paymentMode === 'live' ? env.razorpayKeyId || null : null,
      amountPaise: Math.round(amount * 100),
      currency: 'INR',
      paymentId: payment.id,
    });
  })
);

paymentsRouter.get(
  '/config',
  (_req, res) => {
    res.json({
      paymentMode: env.paymentMode,
      razorpayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
      razorpayKeyId: env.paymentMode === 'live' ? env.razorpayKeyId || null : null,
      webhookConfigured: Boolean(env.razorpayWebhookSecret),
    });
  }
);

paymentsRouter.post(
  '/verify-razorpay',
  validateBody(
    z.object({
      razorpay_order_id: z.string().min(4),
      razorpay_payment_id: z.string().min(4),
      razorpay_signature: z.string().min(10),
      method: z.enum(['upi', 'card', 'netbanking', 'wallet']).default('upi'),
    })
  ),
  asyncHandler(async (req, res) => {
    if (!env.razorpayKeySecret) {
      throw new AppError('Razorpay secret not configured', 503, 'GATEWAY_NOT_CONFIGURED');
    }
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, method } = req.body;
    const expectedPayload = `${razorpay_order_id}|${razorpay_payment_id}`;
    if (!verifyRazorpaySignature(expectedPayload, razorpay_signature, env.razorpayKeySecret)) {
      throw new ForbiddenError('Invalid Razorpay checkout signature');
    }

    const payment = await prisma.payment.findUnique({ where: { gatewayOrderId: razorpay_order_id } });
    if (!payment) throw new NotFoundError('Payment intent not found');

    const outcome = await processVerifiedPaymentWebhook({
      event: 'payment.verified_checkout',
      payload: {
        payment: {
          entity: {
            id: razorpay_payment_id,
            order_id: razorpay_order_id,
            method,
            amount: Math.round(Number(payment.amount) * 100),
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });

    res.json({ ok: true, ...outcome });
  })
);

// Signed gateway webhook endpoint (Razorpay / HMAC-SHA256)
paymentsRouter.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    if (typeof signature !== 'string' || !signature) {
      throw new ForbiddenError('Missing webhook signature');
    }

    const rawBody =
      typeof (req as any).rawBody === 'string'
        ? (req as any).rawBody
        : JSON.stringify(req.body);

    const valid = verifyRazorpaySignature(rawBody, signature, env.razorpayWebhookSecret);
    if (!valid) {
      throw new ForbiddenError('Invalid webhook signature');
    }

    const outcome = await processVerifiedPaymentWebhook(req.body);
    res.json({ ok: true, ...outcome });
  })
);

// Sandbox-only helper: signs and invokes the real webhook verifier to test end-to-end payment flow
paymentsRouter.post(
  '/sandbox-confirm',
  validateBody(
    z.object({
      gatewayOrderId: z.string().min(4),
      method: z.enum(['upi', 'card', 'netbanking', 'wallet']).default('upi'),
    })
  ),
  asyncHandler(async (req, res) => {
    if (env.paymentMode !== 'sandbox') {
      throw new ForbiddenError('Sandbox confirmation is disabled in live mode');
    }

    const payment = await prisma.payment.findUnique({
      where: { gatewayOrderId: req.body.gatewayOrderId },
    });
    if (!payment) throw new NotFoundError('Payment intent not found');

    const gatewayPaymentId = `pay_sbx_${crypto.randomBytes(6).toString('hex')}`;
    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: gatewayPaymentId,
            order_id: payment.gatewayOrderId,
            method: req.body.method,
            amount: Math.round(Number(payment.amount) * 100),
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    };

    const raw = JSON.stringify(webhookPayload);
    const sig = crypto.createHmac('sha256', env.razorpayWebhookSecret).update(raw).digest('hex');
    if (!verifyRazorpaySignature(raw, sig, env.razorpayWebhookSecret)) {
      throw new ForbiddenError('Signature self-check failed');
    }

    const outcome = await processVerifiedPaymentWebhook(webhookPayload);
    res.json({
      sandbox: true,
      note: 'Verified via server HMAC-SHA256 webhook pipeline (sandbox mode)',
      ...outcome,
    });
  })
);
