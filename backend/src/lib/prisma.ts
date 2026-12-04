import { PrismaClient } from '@prisma/client';

export async function configureSqlite(client: PrismaClient) {
  const url = process.env.DATABASE_URL || '';
  if (!url.startsWith('file:')) return;
  await client.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await client.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
}

export const prisma = new PrismaClient();
