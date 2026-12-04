import { PrismaClient } from '@prisma/client';

export async function configureSqlite(client: PrismaClient) {
  await client.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await client.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
}

export const prisma = new PrismaClient();
