import { beforeAll, describe, expect, it } from 'vitest';

type ParseEnv = typeof import('./env')['parseEnv'];

const validBase: NodeJS.ProcessEnv = {
  DATABASE_URL: 'postgresql://unior:secret@localhost:5432/unior_repo?schema=public',
  JWT_SECRET: 'a1b2c3d4'.repeat(8),
  JWT_REFRESH_SECRET: 'e5f6g7h8'.repeat(8),
};

let parseEnv: ParseEnv;

beforeAll(async () => {
  Object.assign(process.env, validBase);
  ({ parseEnv } = await import('./env.js'));
});

describe('parseEnv', () => {
  it('applies safe development defaults', () => {
    const env = parseEnv({ ...validBase });

    expect(env.nodeEnv).toBe('development');
    expect(env.port).toBe(4000);
    expect(env.apiPrefix).toBe('/api/v1');
    expect(env.corsOrigins).toEqual(['http://localhost:5173']);
    expect(env.publicBaseUrl).toBe('http://localhost:4000');
    expect(env.maxFileSizeBytes).toBe(20 * 1024 * 1024);
    expect(env.shutdownDrainTimeoutMs).toBe(30000);
  });

  it('requires explicit CORS and public base URL in production', () => {
    expect(() => parseEnv({ ...validBase, NODE_ENV: 'production' })).toThrow(/CORS_ORIGIN/);
    expect(() => parseEnv({
      ...validBase,
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://repositorio.example.edu',
    })).toThrow(/PUBLIC_BASE_URL/);
  });

  it('accepts a normalized comma-separated CORS list', () => {
    const env = parseEnv({
      ...validBase,
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://repositorio.example.edu/, https://admin.example.edu',
      PUBLIC_BASE_URL: 'https://repositorio.example.edu/',
    });

    expect(env.corsOrigins).toEqual([
      'https://repositorio.example.edu',
      'https://admin.example.edu',
    ]);
    expect(env.publicBaseUrl).toBe('https://repositorio.example.edu');
    expect(env.corsOrigin).toBe('https://repositorio.example.edu');
  });

  it('rejects malformed numeric, prefix and duration values', () => {
    expect(() => parseEnv({ ...validBase, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => parseEnv({ ...validBase, MAX_FILE_SIZE_BYTES: '0' })).toThrow(/MAX_FILE_SIZE_BYTES/);
    expect(() => parseEnv({ ...validBase, API_PREFIX: 'api' })).toThrow(/API_PREFIX/);
    expect(() => parseEnv({ ...validBase, JWT_EXPIRES_IN: 'soon' })).toThrow(/JWT_EXPIRES_IN/);
    expect(() => parseEnv({ ...validBase, SHUTDOWN_DRAIN_TIMEOUT_MS: '10' })).toThrow(/SHUTDOWN_DRAIN_TIMEOUT_MS/);
  });

  it('never includes secret values in validation errors', () => {
    try {
      parseEnv({ ...validBase, NODE_ENV: 'production' });
      throw new Error('Expected production validation to fail');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain(validBase.JWT_SECRET as string);
      expect(message).not.toContain(validBase.JWT_REFRESH_SECRET as string);
    }
  });
});
