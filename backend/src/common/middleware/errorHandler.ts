import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  console.error('[Unhandled Error]', err);
  const prismaCode = (err as any)?.code;
  return res.status(500).json({
    error: {
      code: prismaCode ? `DB_${prismaCode}` : 'INTERNAL_SERVER_ERROR',
      message:
        prismaCode === 'P2028'
          ? 'Database transaction timed out. Please retry your checkout.'
          : 'An unexpected error occurred. Please try again.',
    },
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
