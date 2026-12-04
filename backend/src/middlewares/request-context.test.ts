import { EventEmitter } from 'events';
import { beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { NextFunction, Request, Response } from 'express';
import { configureLogger } from '../config/logger';
import { getActiveRequestCount, requestContext, waitForDrain } from './request-context.middleware';

type ErrorHandler = typeof import('./error.middleware')['errorHandler'];

let errorHandler: ErrorHandler;
let writeSpy: MockInstance<typeof process.stdout.write>;

class FakeResponse extends EventEmitter {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;

  setHeader(name: string, value: string | number) {
    this.headers[name] = String(value);
    return this;
  }

  getHeader(name: string) {
    return this.headers[name];
  }

  status(code: number) {
    this.statusCode = code;
    return this;
  }

  json(body: unknown) {
    this.body = body;
    return this;
  }
}

function createRequest() {
  return {
    method: 'GET',
    path: '/api/v1/health',
    originalUrl: '/api/v1/health',
    headers: { authorization: 'Bearer secret-token' },
    header(name: string) {
      return name === 'x-request-id' ? undefined : undefined;
    },
  } as unknown as Request;
}

beforeAll(async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unior:secret@localhost:5432/unior_repo?schema=public',
    JWT_SECRET: 'a1b2c3d4'.repeat(8),
    JWT_REFRESH_SECRET: 'e5f6g7h8'.repeat(8),
  });
  ({ errorHandler } = await import('./error.middleware.js'));
});

beforeEach(() => {
  configureLogger('info');
  writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

describe('request logging', () => {
  it('sets X-Request-Id and logs one completion for a successful request', () => {
    const req = createRequest();
    const res = new FakeResponse();
    const next = vi.fn() as unknown as NextFunction;

    requestContext(req, res as unknown as Response, next);
    expect(res.getHeader('X-Request-Id')).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(next).toHaveBeenCalledTimes(1);

    res.emit('finish');
    res.emit('finish');

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(writeSpy.mock.calls[0][0]));
    expect(entry.event).toBe('request.completed');
    expect(entry.status).toBe(200);
    expect(JSON.stringify(entry)).not.toContain('secret-token');
  });

  it('logs exactly one request.failed for a 500 and suppresses completion', () => {
    const req = createRequest();
    const res = new FakeResponse();
    const next = vi.fn() as unknown as NextFunction;

    requestContext(req, res as unknown as Response, next);
    errorHandler(new Error('boom password=sensitive-value'), req, res as unknown as Response, next);
    res.emit('finish');

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(writeSpy.mock.calls[0][0]));
    expect(entry.event).toBe('request.failed');
    expect(entry.status).toBe(500);
    expect(entry.requestId).toBe(res.getHeader('X-Request-Id'));
    expect(JSON.stringify(entry)).not.toContain('sensitive-value');
  });
});

describe('request drain tracking', () => {
  it('resolves when all active requests finish', async () => {
    const req = createRequest();
    const res = new FakeResponse();

    requestContext(req, res as unknown as Response, vi.fn() as unknown as NextFunction);
    expect(getActiveRequestCount()).toBe(1);

    const drain = waitForDrain(1000);
    res.emit('finish');

    await expect(drain).resolves.toBe(true);
    expect(getActiveRequestCount()).toBe(0);
  });

  it('times out when an active request does not finish', async () => {
    const req = createRequest();
    const res = new FakeResponse();

    requestContext(req, res as unknown as Response, vi.fn() as unknown as NextFunction);

    await expect(waitForDrain(20)).resolves.toBe(false);
    expect(getActiveRequestCount()).toBe(1);

    res.emit('finish');
    expect(getActiveRequestCount()).toBe(0);
  });
});
