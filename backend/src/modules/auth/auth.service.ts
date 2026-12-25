import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AppError, UnauthorizedError } from '../../common/errors';

function signAccessToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function issueTokens(userId: string, email: string) {
  const accessToken = signAccessToken(userId, email);
  const rawRefresh = crypto.randomBytes(40).toString('hex');
  const tokenHash = hashToken(rawRefresh);
  const expiresAt = new Date(Date.now() + env.jwtRefreshExpiresDays * 86400 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { accessToken, refreshToken: rawRefresh };
}

import { getCached, setCached, invalidateCacheByPrefix } from '../../common/cache';

export async function formatUserProfile(userId: string) {
  const cacheKey = `auth:profile:${userId}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      userRoles: {
        select: {
          role: {
            select: {
              slug: true,
              rolePermissions: { select: { permission: { select: { code: true } } } },
            },
          },
        },
      },
      affiliate: { select: { status: true, referralCode: true } },
    },
  });

  if (!user) throw new UnauthorizedError('User not found');

  const roles = user.userRoles.map((ur) => ur.role.slug);
  const permissions = Array.from(
    new Set(user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code)))
  );

  const profile = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    roles,
    permissions,
    isAdmin: roles.some((r) => r !== 'customer') || permissions.length > 0,
    affiliateStatus: user.affiliate?.status ?? null,
    referralCode: user.affiliate?.referralCode ?? null,
  };
  setCached(cacheKey, profile, 30_000);
  return profile;
}

export function invalidateUserProfileCache(userId?: string) {
  invalidateCacheByPrefix(userId ? `auth:profile:${userId}` : 'auth:profile:');
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}) {
  const email = input.email.trim().toLowerCase();
  const phone = input.phone?.trim() || null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email }, ...(phone ? [{ phone }] : [])],
    },
  });

  if (existing) {
    throw new AppError('An account with this email or mobile number already exists', 409, 'ACCOUNT_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const customerRole = await prisma.role.findUnique({ where: { slug: 'customer' } });

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name.trim(),
        email,
        phone,
        passwordHash,
      },
    });
    if (customerRole) {
      await tx.userRole.create({
        data: { userId: created.id, roleId: customerRole.id },
      });
    }
    await tx.customerProfile.create({
      data: { userId: created.id },
    });
    await tx.wishlist.create({
      data: { userId: created.id },
    });
    return created;
  });

  const tokens = await issueTokens(user.id, user.email);
  const profile = await formatUserProfile(user.id);
  return { ...tokens, user: profile };
}

export async function loginUser(input: { identifier: string; password: string }) {
  const id = input.identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: id.toLowerCase() }, { phone: id }],
    },
  });

  if (!user || user.status !== 'ACTIVE') {
    throw new UnauthorizedError('Invalid credentials');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid credentials');
  }

  const tokens = await issueTokens(user.id, user.email);
  const profile = await formatUserProfile(user.id);
  return { ...tokens, user: profile };
}

export async function refreshSession(rawRefreshToken: string) {
  const tokenHash = hashToken(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueTokens(existing.user.id, existing.user.email);
  const profile = await formatUserProfile(existing.user.id);
  return { ...tokens, user: profile };
}

export async function logoutSession(rawRefreshToken?: string) {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new UnauthorizedError('User not found');

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}
