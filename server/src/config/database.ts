import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

// If running in Vercel Serverless environment, copy SQLite database to writeable /tmp directory
if (process.env.VERCEL && process.env.DATABASE_URL?.startsWith('file:/tmp/')) {
  const targetDbPath = '/tmp/dev.db';
  if (!fs.existsSync(targetDbPath)) {
    try {
      const sourceDbPath = path.resolve(process.cwd(), 'server/prisma/dev.db');
      if (fs.existsSync(sourceDbPath)) {
        fs.copyFileSync(sourceDbPath, targetDbPath);
        console.log(`[Database] Copied SQLite DB from ${sourceDbPath} to ${targetDbPath}`);
      } else {
        console.error(`[Database] Source SQLite DB not found at ${sourceDbPath}`);
      }
    } catch (err: any) {
      console.error('[Database] Failed to copy SQLite DB to /tmp:', err.message);
    }
  }
}

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
