import type { NextFunction, Request, Response } from 'express';
import { asyncHandler, forbidden, unauthorized } from '../errors';
import type { AuthService } from '../services/authService';

export interface RequestUser {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'BLOCKED';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: RequestUser;
    }
  }
}

function bearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(authService: AuthService) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (!token) {
      throw unauthorized('UNAUTHORIZED', 'Требуется авторизация');
    }

    const payload = authService.verifyAccessToken(token);
    const user = await authService.getUserById(payload.sub);
    if (String(user.status) !== 'ACTIVE') {
      throw forbidden('ACCOUNT_BLOCKED', 'Учётная запись заблокирована');
    }

    req.user = {
      id: String(user.id),
      email: String(user.email),
      fullName: String(user.full_name),
      role: String(user.role) as RequestUser['role'],
      status: String(user.status) as RequestUser['status'],
    };
    next();
  });
}

export function optionalAuth(authService: AuthService) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (!token) {
      next();
      return;
    }

    try {
      const payload = authService.verifyAccessToken(token);
      const user = await authService.getUserById(payload.sub);
      if (String(user.status) === 'ACTIVE') {
        req.user = {
          id: String(user.id),
          email: String(user.email),
          fullName: String(user.full_name),
          role: String(user.role) as RequestUser['role'],
          status: String(user.status) as RequestUser['status'],
        };
      }
    } catch {
      // Невалидный необязательный токен не должен ломать публичные списки.
    }

    next();
  });
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') {
    next(forbidden('ADMIN_ACCESS_REQUIRED', 'Требуется роль администратора'));
    return;
  }
  next();
}
