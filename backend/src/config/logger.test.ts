import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { configureLogger, logger, redact } from './logger';

let writeSpy: MockInstance<typeof process.stdout.write>;

beforeEach(() => {
  configureLogger('info');
  writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('redact', () => {
  it('removes sensitive keys without losing operational fields', () => {
    const result = redact({
      requestId: 'req-123',
      method: 'GET',
      path: '/api/v1/health',
      headers: { authorization: 'Bearer token-value', 'content-type': 'application/json' },
      JWT_SECRET: 'secret-value',
      databaseUrl: 'postgresql://user:password@localhost/db',
      password: 'plain-password',
      email: 'user@example.com',
    }) as Record<string, any>;

    expect(result.requestId).toBe('req-123');
    expect(result.method).toBe('GET');
    expect(result.headers['content-type']).toBe('application/json');
    expect(result.headers.authorization).toBe('[REDACTED]');
    expect(result.JWT_SECRET).toBe('[REDACTED]');
    expect(result.databaseUrl).toBe('[REDACTED]');
    expect(result.password).toBe('[REDACTED]');
    expect(result.email).toBe('[REDACTED]');
  });

  it('redacts token-like and connection-string values', () => {
    expect(redact('Bearer abc.def.ghi')).toBe('[REDACTED]');
    expect(redact('eyJhbGciOiJIUzI1NiJ9.abc.signature')).toBe('[REDACTED]');
    expect(redact('postgresql://user:pass@localhost:5432/db')).toBe('[REDACTED]');
  });
});

describe('logger', () => {
  it('writes one structured JSON entry with redacted metadata', () => {
    logger.error('request.failed', {
      requestId: 'req-123',
      token: 'eyJhbGciOiJIUzI1NiJ9.abc.signature',
      status: 500,
    });

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(writeSpy.mock.calls[0][0]));
    expect(entry.event).toBe('request.failed');
    expect(entry.level).toBe('error');
    expect(entry.requestId).toBe('req-123');
    expect(entry.status).toBe(500);
    expect(entry.token).toBe('[REDACTED]');
    expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('suppresses entries below the configured level', () => {
    configureLogger('warn');

    logger.info('request.completed', { requestId: 'req-456' });
    logger.error('request.failed', { requestId: 'req-456' });

    expect(writeSpy).toHaveBeenCalledTimes(1);
  });
});
