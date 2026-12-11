import { Prisma } from '@prisma/client';
import crypto from 'node:crypto';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../common/errors';
import { hydrateCart } from '../cart/cart.routes';
import { invalidateCacheByPrefix } from '../../common/cache';

export interface CheckoutInput {
  userId?: string;
  sessionToken: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country?: string;
  };
  notes?: string;
  affiliateCode?: string;
  utm?: Record<string, string>;
}

export async function checkoutOrder(input: CheckoutInput) {
  const cart = await prisma.cart.findFirst({
    where: {
      ...(input.userId
        ? { OR: [{ userId: input.userId }, ...(input.sessionToken ? [{ sessionToken: input.sessionToken }] : [])] }
        : { sessionToken: input.sessionToken }),
      items: { some: {} },
    },
    include: { items: true },
    orderBy: { updatedAt: 'desc' },
  });

  if (!cart || cart.items.length === 0) {
    throw new AppError('Your shopping bag is empty', 400, 'EMPTY_CART');
  }

  const hydrated = await hydrateCart(cart.id);

  const websiteChannel = await prisma.salesChannel.findUnique({ where: { code: 'website' } });
  if (!websiteChannel) {
    throw new AppError('Website sales channel not configured', 500, 'CHANNEL_MISSING');
  }

  const refCode = (input.affiliateCode || cart.affiliateCode || '').trim().toUpperCase();
  let affiliateId: string | null = null;
  let couponId: string | null = null;

  if (hydrated.couponCode) {
    const coupon = await prisma.coupon.findUnique({ where: { code: hydrated.couponCode } });
    if (coupon) {
      couponId = coupon.id;
      if (coupon.affiliateId) affiliateId = coupon.affiliateId;
    }
  }

  if (!affiliateId && refCode) {
    const aff = await prisma.affiliate.findFirst({
      where: { referralCode: refCode, status: 'APPROVED' },
    });
    if (aff && aff.userId !== input.userId && aff.email.toLowerCase() !== input.customerEmail.toLowerCase()) {
      affiliateId = aff.id;
    }
  }

  const targetSalesChannelId = affiliateId
    ? (await prisma.salesChannel.findUnique({ where: { code: 'affiliate' } }))?.id || websiteChannel.id
    : websiteChannel.id;

  const order = await prisma.$transaction(
    async (tx) => {
      let costOfGoods = 0;
      const orderItemsData: Prisma.OrderItemCreateWithoutOrderInput[] = [];
      const reservationPayload: Array<{ inventoryId: string; quantity: number }> = [];

      for (const item of hydrated.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
          include: { variants: true },
        });
        if (!product || product.status !== 'ACTIVE') {
          throw new AppError(`${item.name} is no longer available`, 400, 'PRODUCT_UNAVAILABLE');
        }

        const inv = await tx.inventory.findFirst({
          where: {
            productId: item.productId,
            variantId: item.variantId ?? null,
          },
        });

        if (!inv || inv.availableQty < item.quantity) {
          throw new AppError(
            `Insufficient stock for ${item.name}${item.variantTitle ? ` (${item.variantTitle})` : ''}`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }

        // Reserve inventory during checkout to prevent overselling
        await tx.inventory.update({
          where: { id: inv.id },
          data: {
            availableQty: { decrement: item.quantity },
            reservedQty: { increment: item.quantity },
          },
        });

        reservationPayload.push({ inventoryId: inv.id, quantity: item.quantity });

        const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : null;
        const unitCost = Number(variant?.costPrice ?? product.baseCostPrice);
        costOfGoods += unitCost * item.quantity;

        orderItemsData.push({
          product: { connect: { id: product.id } },
          ...(variant ? { variant: { connect: { id: variant.id } } } : {}),
          sku: item.sku,
          title: product.name,
          variantTitle: item.variantTitle,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost,
          discountAmount: 0,
          taxAmount: Math.round(item.lineTotal * (Number(product.taxRate) / 100)),
          lineTotal: item.lineTotal,
          customisationJson: item.customisation ? (item.customisation as Prisma.InputJsonValue) : undefined,
        });
      }

      const orderNumber = `RR-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          salesChannelId: targetSalesChannelId,
          userId: input.userId ?? null,
          customerName: input.customerName.trim(),
          customerEmail: input.customerEmail.trim().toLowerCase(),
          customerPhone: input.customerPhone.trim(),
          shippingAddressJson: input.shippingAddress as Prisma.InputJsonValue,
          billingAddressJson: input.shippingAddress as Prisma.InputJsonValue,
          subtotal: hydrated.summary.subtotal,
          discountAmount: hydrated.summary.discountAmount,
          taxAmount: hydrated.summary.taxIncludedEstimate,
          shippingCharge: hydrated.summary.shippingCharge,
          costOfGoods,
          totalAmount: hydrated.summary.totalAmount,
          status: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          couponId,
          affiliateId,
          attributionSource: affiliateId ? `AFFILIATE:${refCode || 'COUPON'}` : input.utm?.utm_source || 'DIRECT',
          utmJson: input.utm ? (input.utm as Prisma.InputJsonValue) : undefined,
          notes: input.notes,
          items: { create: orderItemsData },
        },
        include: { items: true },
      });

      const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
      if (reservationPayload.length > 0) {
        await tx.inventoryReservation.createMany({
          data: reservationPayload.map((r) => ({
            inventoryId: r.inventoryId,
            orderId: createdOrder.id,
            sessionKey: input.sessionToken,
            quantity: r.quantity,
            status: 'ACTIVE',
            expiresAt,
          })),
        });
        await tx.inventoryMovement.createMany({
          data: reservationPayload.map((r) => ({
            inventoryId: r.inventoryId,
            type: 'RESERVE',
            quantityDelta: -r.quantity,
            referenceType: 'ORDER',
            referenceId: createdOrder.id,
            note: `Reserved for order ${createdOrder.orderNumber}`,
          })),
        });
      }

      if (couponId) {
        await tx.coupon.update({
          where: { id: couponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

      return createdOrder;
    },
    { maxWait: 10000, timeout: 30000 }
  );

  invalidateCacheByPrefix('catalogue:');
  invalidateCacheByPrefix('admin-dash:');
  return order;
}

export async function releaseExpiredReservations() {
  const now = new Date();
  const expired = await prisma.inventoryReservation.findMany({
    where: { status: 'ACTIVE', expiresAt: { lt: now } },
  });

  for (const resv of expired) {
    await prisma.$transaction(async (tx) => {
      await tx.inventoryReservation.update({
        where: { id: resv.id },
        data: { status: 'EXPIRED' },
      });
      await tx.inventory.update({
        where: { id: resv.inventoryId },
        data: {
          availableQty: { increment: resv.quantity },
          reservedQty: { decrement: resv.quantity },
        },
      });
      await tx.inventoryMovement.create({
        data: {
          inventoryId: resv.inventoryId,
          type: 'RELEASE',
          quantityDelta: resv.quantity,
          referenceType: 'RESERVATION_EXPIRED',
          referenceId: resv.id,
          note: 'Released expired checkout reservation',
        },
      });
    });
  }
}

export async function getOrderByNumber(orderNumber: string, userId?: string) {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: true,
      payments: true,
      shipments: true,
      returns: true,
      salesChannel: true,
    },
  });
  if (!order) throw new NotFoundError('Order not found');
  if (userId && order.userId && order.userId !== userId) {
    throw new NotFoundError('Order not found');
  }
  invalidateCacheByPrefix('catalogue:');
  invalidateCacheByPrefix('admin-dash:');
  return order;
}
