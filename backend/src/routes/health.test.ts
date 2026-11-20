import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Request, Response } from 'express';
import { pingDatabase } from '../config/prisma';
import { diagnosticsHandler, livenessHandler, readinessHandler } from './health';

vi.mock('../config/prisma', () => ({ pingDatabase: vi.fn() }));

const mockedPing = vi.mocked(pingDatabase);

function createResponse() {
  const res = {
    statusCode: 200,
    body: undefined as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return res as typeof res & Response;
}

function createRequest(address = '127.0.0.1') {
  return {
    ip: address,
    socket: { remoteAddress: address },
  } as unknown as Request;
}

beforeEach(() => {
  mockedPing.mockReset();
});

describe('health handlers', () => {
  it('keeps liveness static and independent from PostgreSQL', () => {
    const res = createResponse();

    livenessHandler(createRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('unior-repositorio-api');
    expect(mockedPing).not.toHaveBeenCalled();
  });

  it('reports readiness from SELECT 1 without exposing connection details', async () => {
    mockedPing.mockResolvedValueOnce(undefined);
    const okRes = createResponse();
    await readinessHandler(createRequest(), okRes);

    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.checks).toEqual({ database: 'ok' });
    expect(JSON.stringify(okRes.body)).not.toMatch(/postgres|DATABASE_URL|password/i);

    mockedPing.mockRejectedValueOnce(new Error('connection refused with password=secret'));
    const failRes = createResponse();
    await readinessHandler(createRequest(), failRes);

    expect(failRes.statusCode).toBe(503);
    expect(failRes.body.checks).toEqual({ database: 'error' });
    expect(JSON.stringify(failRes.body)).not.toContain('password');
  });

  it('restricts deep diagnostics to internal addresses', async () => {
    mockedPing.mockResolvedValue(undefined);
    const publicRes = createResponse();

    await diagnosticsHandler(createRequest('8.8.8.8'), publicRes);

    expect(publicRes.statusCode).toBe(404);
    expect(mockedPing).not.toHaveBeenCalled();

    const internalRes = createResponse();
    await diagnosticsHandler(createRequest('fdaa:0:1::2'), internalRes);

    expect(internalRes.statusCode).toBe(200);
    expect(internalRes.body.checks.database).toBe('ok');
    expect(typeof internalRes.body.checks.latencyMs).toBe('number');
    expect(JSON.stringify(internalRes.body)).not.toMatch(/DATABASE_URL|postgres|secret/i);
  });
});
