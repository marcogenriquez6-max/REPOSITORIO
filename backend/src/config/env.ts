import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';
import { assertStrongJwtSecret } from './security';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const NODE_ENVS = ['development', 'test', 'production'] as const;
const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error'] as const;

type EnvInput = NodeJS.ProcessEnv;

function jwtSecretSchema(field: string) {
  return z.string().trim().superRefine((value, ctx) => {
    try {
      assertStrongJwtSecret(field, value);
    } catch (error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: error instanceof Error ? error.message : `${field} is invalid`,
      });
    }
  });
}

function corsOriginsSchema(field: string) {
  return z.string().trim().min(1).superRefine((value, ctx) => {
    const origins = value.split(',').map((origin) => origin.trim()).filter(Boolean);
    const invalid = origins.some((origin) => {
      try {
        return !['http:', 'https:'].includes(new URL(origin).protocol);
      } catch {
        return true;
      }
    });
    if (invalid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${field} must contain valid http(s) URLs separated by commas`,
      });
    }
  }).transform((value) => value.split(',').map((origin) => origin.trim().replace(/\/$/, '')).filter(Boolean));
}

const durationSchema = z.string().trim().regex(/^\d+\s*(ms|s|m|h|d|w|y)?$/i, {
  message: 'duration must be a number optionally followed by ms, s, m, h, d, w or y',
});

const envSchema = z.object({
  NODE_ENV: z.enum(NODE_ENVS),
  PORT: z.coerce.number().int().min(1).max(65535),
  API_PREFIX: z.string().trim().startsWith('/'),
  CORS_ORIGIN: corsOriginsSchema('CORS_ORIGIN'),
  PUBLIC_BASE_URL: z.string().trim().url().transform((value) => value.replace(/\/$/, '')),
  DATABASE_URL: z.string().trim().min(1),
  JWT_SECRET: jwtSecretSchema('JWT_SECRET'),
  JWT_EXPIRES_IN: durationSchema,
  JWT_REFRESH_SECRET: jwtSecretSchema('JWT_REFRESH_SECRET'),
  JWT_REFRESH_EXPIRES_IN: durationSchema,
  STORAGE_ROOT: z.string().trim().min(1),
  MAX_FILE_SIZE_BYTES: z.coerce.number().int().positive(),
  LOG_LEVEL: z.enum(LOG_LEVELS),
  SHUTDOWN_DRAIN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000),
});

export function parseEnv(raw: EnvInput = process.env) {
  const nodeEnv = raw.NODE_ENV?.trim() || 'development';
  const isProd = nodeEnv === 'production';

  const candidate: EnvInput = {
    ...raw,
    NODE_ENV: nodeEnv,
    PORT: raw.PORT?.trim() || '4000',
    API_PREFIX: raw.API_PREFIX?.trim() || '/api/v1',
    CORS_ORIGIN: raw.CORS_ORIGIN?.trim() || (isProd ? undefined : 'http://localhost:5173'),
    PUBLIC_BASE_URL: raw.PUBLIC_BASE_URL?.trim() || (isProd ? undefined : 'http://localhost:4000'),
    JWT_EXPIRES_IN: raw.JWT_EXPIRES_IN?.trim() || '15m',
    JWT_REFRESH_EXPIRES_IN: raw.JWT_REFRESH_EXPIRES_IN?.trim() || '7d',
    STORAGE_ROOT: raw.STORAGE_ROOT?.trim() || './storage',
    MAX_FILE_SIZE_BYTES: raw.MAX_FILE_SIZE_BYTES?.trim() || String(20 * 1024 * 1024),
    LOG_LEVEL: raw.LOG_LEVEL?.trim() || 'info',
    SHUTDOWN_DRAIN_TIMEOUT_MS: raw.SHUTDOWN_DRAIN_TIMEOUT_MS?.trim() || '30000',
  };

  const parsed = envSchema.safeParse(candidate);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  if (data.JWT_SECRET === data.JWT_REFRESH_SECRET) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  }

  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    apiPrefix: data.API_PREFIX,
    corsOrigin: data.CORS_ORIGIN[0],
    corsOrigins: data.CORS_ORIGIN,
    publicBaseUrl: data.PUBLIC_BASE_URL,
    databaseUrl: data.DATABASE_URL,
    jwtSecret: data.JWT_SECRET,
    jwtExpiresIn: data.JWT_EXPIRES_IN,
    jwtRefreshSecret: data.JWT_REFRESH_SECRET,
    jwtRefreshExpiresIn: data.JWT_REFRESH_EXPIRES_IN,
    storageRoot: path.resolve(process.cwd(), data.STORAGE_ROOT),
    maxFileSizeBytes: data.MAX_FILE_SIZE_BYTES,
    logLevel: data.LOG_LEVEL,
    shutdownDrainTimeoutMs: data.SHUTDOWN_DRAIN_TIMEOUT_MS,
    isProd: data.NODE_ENV === 'production',
  };
}

export type Env = ReturnType<typeof parseEnv>;

export const env = parseEnv();
