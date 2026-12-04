import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { createAuthMiddleware, getJwtSecret } from '../middleware/auth.js';

const loginSchema = z
  .object({
    email: z.string().trim().optional(),
    username: z.string().trim().optional(),
    password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  })
  .refine((d) => Boolean(d.email || d.username), {
    message: 'Vui lòng nhập email đăng nhập',
  });

function getCookieOptions() {
  const isCrossSiteHttps =
    process.env.NODE_ENV === 'production' ||
    (process.env.FRONTEND_URL || '').startsWith('https://');
  return {
    httpOnly: true,
    sameSite: (isCrossSiteHttps ? 'none' : 'lax') as 'none' | 'lax',
    secure: isCrossSiteHttps,
  };
}

export function createAuthRouter(prisma: PrismaClient) {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(prisma);

  router.post('/login', async (req, res, next) => {
    try {
      const { email, username, password } = loginSchema.parse(req.body);
      const identifier = (email || username || '').trim();
      const user = await prisma.nguoiDung.findFirst({
        where: {
          OR: [{ email: identifier }, { username: identifier }],
        },
        include: { daiLy: true },
      });

      if (!user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng');
      }
      if (user.isLocked) {
        throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản của bạn đã bị khóa');
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng');
      }

      const token = jwt.sign({ userId: user.id }, getJwtSecret(), { expiresIn: '7d' });
      const cookieOpts = getCookieOptions();
      res.cookie('token', token, {
        ...cookieOpts,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          daiLy: user.daiLy,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie('token', getCookieOptions());
    res.json({ message: 'Đã đăng xuất' });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await prisma.nguoiDung.findUnique({
        where: { id: req.user!.id },
        include: { daiLy: true },
      });
      if (!user) {
        throw new AppError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
      }
      res.json({
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          daiLy: user.daiLy,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
