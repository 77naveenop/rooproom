import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../common/middleware/errorHandler';
import { validateBody } from '../../common/middleware/validate';
import { requireAuth, invalidateAuthUserCache } from '../../common/middleware/auth';
import * as authService from './auth.service';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(16).optional(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

authRouter.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerCustomer(req.body);
    res.status(201).json(result);
  })
);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.loginUser(req.body);
    res.json(result);
  })
);

authRouter.post(
  '/refresh',
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.refreshSession(req.body.refreshToken);
    res.json(result);
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await authService.logoutSession(req.body?.refreshToken);
    res.json({ ok: true });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await authService.formatUserProfile(req.user!.id);
    res.json({ user });
  })
);

authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    })
  ),
  asyncHandler(async (req, res) => {
    await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
    invalidateAuthUserCache(req.user!.id);
    res.json({ ok: true, message: 'Password updated successfully' });
  })
);
