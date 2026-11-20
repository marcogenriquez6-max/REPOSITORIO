import { PrismaClient } from '@prisma/client';
import { env } from './env';

export const prisma = new PrismaClient({
  log: env.isProd ? ['error'] : ['error', 'warn'],
});

const RETRYABLE_DATABASE_CODES = new Set(['P1001', 'P1008', 'P1017', 'P2024']);

function isRetryableDatabaseError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code;
  return (
    (code !== undefined && RETRYABLE_DATABASE_CODES.has(code)) ||
    /Can't reach database server|Server has closed the connection|database system is starting up/i.test(error.message)
  );
}

prisma.$use(async (params, next) => {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      return await next(params);
    } catch (error) {
      if (!isRetryableDatabaseError(error) || attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 2000)));
    }
  }
  throw new Error('Unreachable database retry state');
});

export async function pingDatabase() {
  await prisma.$queryRaw`SELECT 1`;
}

export async function connectDatabase(attempts = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await prisma.$connect();
      return;
    } catch (error) {
      if (attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
