import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { PrismaClient } from '@prisma/client';
import { errorHandler } from './lib/errors.js';
import { createAuthRouter } from './routes/auth.js';
import { createDealerRouter } from './routes/dealer.js';
import { createStaffRouter } from './routes/staff.js';
import { createAdminRouter } from './routes/admin.js';

export function createApp(prisma: PrismaClient) {
  const app = express();

  app.use(
    cors({
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', createAuthRouter(prisma));
  app.use('/api/dealer', createDealerRouter(prisma));
  app.use('/api/staff', createStaffRouter(prisma));
  app.use('/api/admin', createAdminRouter(prisma));

  app.use(errorHandler);

  return app;
}
