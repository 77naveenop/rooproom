import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { optionalAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { AppError, NotFoundError } from '../../common/errors';

export const cartRouter = Router();

function resolveSessionToken(req: any): string {
  const headerToken = req.headers['x-cart-session'];
  if (typeof headerToken === 'string' && headerToken.trim().length >= 8) {
    return headerToken.trim();
  }
  return `guest-${crypto.randomUUID()}`;
}

const cartInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      product: {
        include: { images: true, inventory: true },
      },
      variant: {
        include: { inventory: true },
      },
    },
  },
};

function emptyCartState(sessionToken: string) {
  return {
    id: '',
    sessionToken,
    couponCode: null,
    couponDescription: null,
    affiliateCode: null,
    items: [],
    summary: {
      itemCount: 0,
      subtotal: 0,
      discountAmount: 0,
      shippingCharge: 0,
      freeShippingThreshold: 799,
      taxIncludedEstimate: 0,
      totalAmount: 0,
    },
  };
}

export async function getOrCreateCart(userId: string | undefined, sessionToken: string) {
  let cart = userId
    ? await prisma.cart.findFirst({ where: { userId }, include: cartInclude })
    : await prisma.cart.findUnique({ where: { sessionToken }, include: cartInclude });

  if (!cart && userId) {
    const guestCart = await prisma.cart.findUnique({
      where: { sessionToken },
      include: cartInclude,
    });
    if (guestCart) {
      cart = await prisma.cart.update({
        where: { id: guestCart.id },
        data: { userId },
        include: cartInclude,
      });
    }
  }

  if (!cart) {
    cart = await prisma.cart.create({
      data: {
        userId: userId ?? null,
        sessionToken,
      },
      include: cartInclude,
    });
  }

  return formatCart(cart);
}

async function getExistingCartOrEmpty(userId: string | undefined, sessionToken: string) {
  let cart = userId
    ? await prisma.cart.findFirst({ where: { userId }, include: cartInclude })
    : await prisma.cart.findUnique({ where: { sessionToken }, include: cartInclude });

  if (!cart && userId) {
    const guestCart = await prisma.cart.findUnique({
      where: { sessionToken },
      include: cartInclude,
    });
    if (guestCart) {
      cart = await prisma.cart.update({
        where: { id: guestCart.id },
        data: { userId },
        include: cartInclude,
      });
    }
  }

  if (!cart) {
    return emptyCartState(sessionToken);
  }

  return formatCart(cart);
}

export async function hydrateCart(cartId: string) {
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: cartInclude,
  });

  if (!cart) throw new NotFoundError('Cart not found');
  return formatCart(cart);
}

type HydratedCartRecord = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

async function formatCart(cart: HydratedCartRecord) {

  let subtotal = 0;
  const items = cart.items.map((item) => {
    const unitPrice = Number(item.unitPrice);
    const lineTotal = unitPrice * item.quantity;
    subtotal += lineTotal;

    const invList = item.variant
      ? item.variant.inventory
      : item.product.inventory;
    const stock = invList.reduce(
      (sum, inv) => sum + Math.max(0, inv.availableQty - inv.safetyStock),
      0
    );

    const primaryImage =
      item.product.images.find((i) => i.isPrimary)?.url ||
      item.product.images[0]?.url ||
      '/images/placeholder.svg';

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      slug: item.product.slug,
      name: item.product.name,
      sku: item.variant?.sku || item.product.sku,
      variantTitle: item.variant?.title || null,
      colorName: item.variant?.colorName || null,
      imageUrl: primaryImage,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      availableStock: stock,
      customisation: item.customisationJson,
    };
  });

  let discountAmount = 0;
  let couponDetails: { code: string; description: string | null } | null = null;

  if (cart.couponCode) {
    const coupon = await prisma.coupon.findUnique({ where: { code: cart.couponCode } });
    const now = new Date();
    const isCouponValid =
      coupon &&
      coupon.isActive &&
      (!coupon.startsAt || coupon.startsAt <= now) &&
      (!coupon.endsAt || coupon.endsAt >= now) &&
      (!coupon.usageLimit || coupon.usedCount < coupon.usageLimit) &&
      (!coupon.minOrderAmount || subtotal >= Number(coupon.minOrderAmount));

    if (isCouponValid && coupon) {
      if (coupon.discountType === 'PERCENT') {
        discountAmount = Math.round((subtotal * Number(coupon.discountValue)) / 100);
        if (coupon.maxDiscount) {
          discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
        }
      } else {
        discountAmount = Math.min(subtotal, Number(coupon.discountValue));
      }
      couponDetails = { code: coupon.code, description: coupon.description };
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const shippingCharge = discountedSubtotal === 0 ? 0 : discountedSubtotal >= 799 ? 0 : 69;
  const taxAmount = Math.round(discountedSubtotal * 0.12);
  const totalAmount = discountedSubtotal + shippingCharge;

  return {
    id: cart.id,
    sessionToken: cart.sessionToken,
    couponCode: couponDetails?.code || null,
    couponDescription: couponDetails?.description || null,
    affiliateCode: cart.affiliateCode,
    items,
    summary: {
      itemCount: items.reduce((s, i) => s + i.quantity, 0),
      subtotal,
      discountAmount,
      shippingCharge,
      freeShippingThreshold: 799,
      taxIncludedEstimate: taxAmount,
      totalAmount,
    },
  };
}

cartRouter.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const sessionToken = resolveSessionToken(req);
    const cart = await getExistingCartOrEmpty(req.user?.id, sessionToken);
    res.json({ cart });
  })
);

cartRouter.post(
  '/items',
  optionalAuth,
  validateBody(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().optional().nullable(),
      quantity: z.number().int().min(1).max(20).default(1),
      customisation: z.record(z.any()).optional(),
      affiliateCode: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const sessionToken = resolveSessionToken(req);
    const cart = await getOrCreateCart(req.user?.id, sessionToken);

    const product = await prisma.product.findUnique({
      where: { id: req.body.productId },
      include: { variants: true, inventory: true },
    });
    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundError('Product not available');
    }

    const variant = req.body.variantId
      ? product.variants.find((v) => v.id === req.body.variantId && v.isActive)
      : product.variants.find((v) => v.isActive) || null;

    const invRecords = variant
      ? product.inventory.filter((i) => i.variantId === variant.id)
      : product.inventory;
    const availableStock = invRecords.reduce(
      (s, i) => s + Math.max(0, i.availableQty - i.safetyStock),
      0
    );

    const customAddon = Number(req.body.customisation?.addonPrice || 0);
    const basePrice = Number(variant?.sellingPrice ?? product.sellingPrice);
    const unitPrice = basePrice + Math.max(0, customAddon);

    const existingItem = !req.body.customisation
      ? await prisma.cartItem.findFirst({
          where: {
            cartId: cart.id,
            productId: product.id,
            variantId: variant?.id ?? null,
            customisationJson: { equals: Prisma.DbNull },
          },
        })
      : null;

    const desiredQty = (existingItem?.quantity || 0) + req.body.quantity;
    if (desiredQty > availableStock) {
      throw new AppError(`Only ${availableStock} units available in stock`, 409, 'INSUFFICIENT_STOCK');
    }

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: desiredQty },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          variantId: variant?.id ?? null,
          quantity: req.body.quantity,
          unitPrice,
          customisationJson: req.body.customisation
            ? (req.body.customisation as Prisma.InputJsonValue)
            : undefined,
        },
      });
    }

    if (req.body.affiliateCode) {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { affiliateCode: req.body.affiliateCode },
      });
    }

    const updated = await hydrateCart(cart.id);
    res.status(201).json({ cart: updated });
  })
);

cartRouter.patch(
  '/items/:itemId',
  optionalAuth,
  validateBody(z.object({ quantity: z.number().int().min(0).max(20) })),
  asyncHandler(async (req, res) => {
    const sessionToken = resolveSessionToken(req);
    const cart = await getOrCreateCart(req.user?.id, sessionToken);
    const item = await prisma.cartItem.findFirst({
      where: { id: String(req.params.itemId), cartId: cart.id },
      include: { product: { include: { inventory: true } }, variant: { include: { inventory: true } } },
    });
    if (!item) throw new NotFoundError('Cart item not found');

    if (req.body.quantity === 0) {
      await prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      const invList = item.variant ? item.variant.inventory : item.product.inventory;
      const stock = invList.reduce((s, i) => s + Math.max(0, i.availableQty - i.safetyStock), 0);
      if (req.body.quantity > stock) {
        throw new AppError(`Only ${stock} units available`, 409, 'INSUFFICIENT_STOCK');
      }
      await prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity: req.body.quantity },
      });
    }

    const updated = await hydrateCart(cart.id);
    res.json({ cart: updated });
  })
);

cartRouter.delete(
  '/items/:itemId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const sessionToken = resolveSessionToken(req);
    const cart = await getOrCreateCart(req.user?.id, sessionToken);
    await prisma.cartItem.deleteMany({
      where: { id: String(req.params.itemId), cartId: cart.id },
    });
    const updated = await hydrateCart(cart.id);
    res.json({ cart: updated });
  })
);

cartRouter.post(
  '/apply-coupon',
  optionalAuth,
  validateBody(z.object({ code: z.string().trim().min(2).max(40).nullable() })),
  asyncHandler(async (req, res) => {
    const sessionToken = resolveSessionToken(req);
    const cart = await getOrCreateCart(req.user?.id, sessionToken);

    if (!req.body.code) {
      await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
      const updated = await hydrateCart(cart.id);
      return res.json({ cart: updated });
    }

    const code = req.body.code.toUpperCase();
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    const now = new Date();
    if (
      !coupon ||
      !coupon.isActive ||
      (coupon.startsAt && coupon.startsAt > now) ||
      (coupon.endsAt && coupon.endsAt < now) ||
      (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit)
    ) {
      throw new AppError('Coupon code is invalid or expired', 400, 'INVALID_COUPON');
    }

    if (coupon.minOrderAmount && cart.summary.subtotal < Number(coupon.minOrderAmount)) {
      throw new AppError(
        `Minimum order amount of ₹${Number(coupon.minOrderAmount)} required for ${code}`,
        400,
        'MIN_ORDER_NOT_MET'
      );
    }

    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: code },
    });

    const updated = await hydrateCart(cart.id);
    res.json({ cart: updated });
  })
);
