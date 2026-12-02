import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { prisma } from '../../config/prisma';
import { optionalAuth, requireAuth } from '../../common/middleware/auth';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { AppError, NotFoundError } from '../../common/errors';

export const affiliatesRouter = Router();

affiliatesRouter.post(
  '/apply',
  optionalAuth,
  validateBody(
    z.object({
      displayName: z.string().min(2).max(100),
      handle: z.string().min(2).max(80),
      platform: z.enum(['Instagram', 'YouTube', 'Blog', 'Pinterest', 'Other']).default('Instagram'),
      email: z.string().email(),
      phone: z.string().min(8).max(16).optional(),
      preferredCode: z.string().regex(/^[A-Za-z0-9]{4,16}$/).optional(),
      upiId: z.string().max(100).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const email = req.body.email.trim().toLowerCase();
    const existing = await prisma.affiliate.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('An affiliate profile already exists for this email', 409, 'AFFILIATE_EXISTS');
    }

    const baseCode = (
      req.body.preferredCode ||
      req.body.displayName.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) ||
      'CREATOR'
    ).toUpperCase();
    const uniqueSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const codeExists = await prisma.affiliate.findUnique({ where: { referralCode: baseCode } });
    const referralCode = codeExists ? `${baseCode}${uniqueSuffix}` : baseCode;

    const affiliate = await prisma.affiliate.create({
      data: {
        userId: req.user?.id ?? null,
        displayName: req.body.displayName.trim(),
        handle: req.body.handle.trim(),
        platform: req.body.platform,
        email,
        phone: req.body.phone,
        referralCode,
        commissionRate: 10.0,
        status: 'PENDING',
        payoutDetailsJson: req.body.upiId ? { method: 'UPI', upiId: req.body.upiId } : undefined,
      },
    });

    await prisma.notification.create({
      data: {
        audience: 'ADMIN',
        title: `New Creator Application: ${affiliate.displayName}`,
        message: `${affiliate.platform} (${affiliate.handle}) applied with code ${affiliate.referralCode}`,
        type: 'AFFILIATE',
        link: '/admin/affiliates',
      },
    });

    res.status(201).json({ affiliate });
  })
);

affiliatesRouter.post(
  '/track-click',
  validateBody(
    z.object({
      refCode: z.string().min(2).max(40),
      visitorId: z.string().min(4).max(120).optional(),
      linkSlug: z.string().optional(),
      referer: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const code = req.body.refCode.trim().toUpperCase();
    const affiliate = await prisma.affiliate.findFirst({
      where: { referralCode: code, status: 'APPROVED' },
    });

    if (!affiliate) {
      return res.json({ tracked: false });
    }

    const link = req.body.linkSlug
      ? await prisma.affiliateLink.findUnique({ where: { slug: req.body.linkSlug } })
      : null;

    const visitorHash = crypto
      .createHash('sha256')
      .update(req.body.visitorId || req.ip || 'anon')
      .digest('hex')
      .slice(0, 24);

    const ipHash = req.ip
      ? crypto.createHash('sha256').update(req.ip).digest('hex').slice(0, 24)
      : null;

    await prisma.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        affiliateLinkId: link?.id ?? null,
        visitorHash,
        ipHash,
        userAgent: req.headers['user-agent']?.slice(0, 250) ?? null,
        referer: req.body.referer?.slice(0, 250) ?? null,
      },
    });

    res.status(201).json({ tracked: true, referralCode: affiliate.referralCode });
  })
);

affiliatesRouter.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const affiliate = await prisma.affiliate.findFirst({
      where: {
        OR: [{ userId: req.user!.id }, { email: req.user!.email }],
      },
      include: {
        links: { include: { product: { select: { name: true, slug: true } }, campaign: true } },
        coupons: true,
        payouts: { orderBy: { paidAt: 'desc' } },
      },
    });

    if (!affiliate) {
      return res.json({ affiliate: null });
    }

    const [clicksCount, conversions, commissions] = await Promise.all([
      prisma.affiliateClick.count({ where: { affiliateId: affiliate.id } }),
      prisma.affiliateConversion.findMany({
        where: { affiliateId: affiliate.id },
        include: { order: { select: { orderNumber: true, status: true, placedAt: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.affiliateCommission.findMany({
        where: { affiliateId: affiliate.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const eligibleSales = conversions.reduce((s, c) => s + Number(c.attributedAmount), 0);
    const pendingCommission = commissions
      .filter((c) => c.status === 'PENDING' || c.status === 'ELIGIBLE')
      .reduce((s, c) => s + Number(c.commissionAmount), 0);
    const approvedCommission = commissions
      .filter((c) => c.status === 'APPROVED')
      .reduce((s, c) => s + Number(c.commissionAmount), 0);
    const paidCommission = commissions
      .filter((c) => c.status === 'PAID')
      .reduce((s, c) => s + Number(c.commissionAmount), 0);

    res.json({
      affiliate: {
        id: affiliate.id,
        displayName: affiliate.displayName,
        handle: affiliate.handle,
        platform: affiliate.platform,
        referralCode: affiliate.referralCode,
        commissionRate: Number(affiliate.commissionRate),
        status: affiliate.status,
        referralUrl: `/?ref=${affiliate.referralCode}`,
        coupons: affiliate.coupons,
        links: affiliate.links,
        payouts: affiliate.payouts,
      },
      metrics: {
        clicks: clicksCount,
        orders: conversions.length,
        conversionRate: clicksCount > 0 ? Number(((conversions.length / clicksCount) * 100).toFixed(2)) : 0,
        eligibleSales,
        pendingCommission,
        approvedCommission,
        paidCommission,
      },
      conversions,
      commissions,
    });
  })
);
