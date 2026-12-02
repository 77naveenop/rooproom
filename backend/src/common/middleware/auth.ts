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

async function loadAuthUser(userId: string): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      userRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
    },
  });

  if (!user || user.status !== 'ACTIVE') return null;

  const roles = user.userRoles.map((ur) => ur.role.slug);
  const permSet = new Set<string>();
  for (const ur of user.userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permSet.add(rp.permission.code);
    }
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roles,
    permissions: Array.from(permSet),
  };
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
