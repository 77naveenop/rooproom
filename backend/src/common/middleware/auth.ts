import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { ForbiddenError, UnauthorizedError } from '../errors';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roles: string[];
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  email: string;
}

interface CachedAuthEntry {
  user: AuthUser;
  expiresAt: number;
}

const AUTH_CACHE_TTL_MS = 30_000;
const authUserCache = new Map<string, CachedAuthEntry>();

export function invalidateAuthUserCache(userId?: string) {
  if (userId) {
    authUserCache.delete(userId);
  } else {
    authUserCache.clear();
  }
}

async function loadAuthUser(userId: string): Promise<AuthUser | null> {
  const cached = authUserCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.user;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      status: true,
      userRoles: {
        select: {
          role: {
            select: {
              slug: true,
              rolePermissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!user || user.status !== 'ACTIVE') {
    authUserCache.delete(userId);
    return null;
  }

  const roles = user.userRoles.map((ur) => ur.role.slug);
  const permSet = new Set<string>();
  for (const ur of user.userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permSet.add(rp.permission.code);
    }
  }

  const authUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    roles,
    permissions: Array.from(permSet),
  };

  if (authUserCache.size >= 500) {
    const oldest = authUserCache.keys().next().value;
    if (oldest) authUserCache.delete(oldest);
  }
  authUserCache.set(userId, { user: authUser, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  return authUser;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
      const authUser = await loadAuthUser(decoded.sub);
      if (authUser) req.user = authUser;
    }
  } catch {
    // Ignore invalid optional tokens
  }
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing bearer token');
    }
    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const authUser = await loadAuthUser(decoded.sub);
    if (!authUser) {
      throw new UnauthorizedError('Invalid or inactive user session');
    }
    req.user = authUser;
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export function requirePermission(...required: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (req.user.roles.includes('owner')) {
      return next();
    }
    const hasAll = required.every((perm) => req.user!.permissions.includes(perm));
    if (!hasAll) {
      return next(new ForbiddenError(`Missing required permission: ${required.join(', ')}`));
    }
    return next();
  };
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new UnauthorizedError());
  }
  const isStaff = req.user.roles.some((r) => r !== 'customer') || req.user.permissions.length > 0;
  if (!isStaff) {
    return next(new ForbiddenError('Admin access required'));
  }
  return next();
}
