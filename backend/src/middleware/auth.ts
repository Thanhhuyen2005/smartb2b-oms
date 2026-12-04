import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';

export type UserRole = 'DEALER' | 'STAFF' | 'ADMIN';

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  fullName: string;
  role: UserRole;
  dealerId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function getJwtSecret() {
  return process.env.JWT_SECRET || 'smartb2b-oms-super-secret-dev-key-2026';
}

export function createAuthMiddleware(prisma: PrismaClient) {
  async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      let token = req.cookies?.token as string | undefined;
      if (!token && req.headers.authorization?.startsWith('Bearer ')) {
        token = req.headers.authorization.slice(7);
      }
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục');
      }

      let payload: { userId: number };
      try {
        payload = jwt.verify(token, getJwtSecret()) as { userId: number };
      } catch {
        throw new AppError(401, 'INVALID_TOKEN', 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ');
      }

      const dbUser = await prisma.nguoiDung.findUnique({
        where: { id: payload.userId },
        include: { daiLy: { select: { id: true } } },
      });

      if (!dbUser) {
        throw new AppError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
      }
      if (dbUser.isLocked) {
        throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản của bạn đã bị khóa');
      }

      req.user = {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role as UserRole,
        dealerId: dbUser.daiLy?.id ?? null,
      };
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireRole(...allowedRoles: UserRole[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user) {
        next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập'));
        return;
      }
      if (!allowedRoles.includes(req.user.role)) {
        next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'));
        return;
      }
      next();
    };
  }

  return { requireAuth, requireRole };
}
