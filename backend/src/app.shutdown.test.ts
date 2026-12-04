import type { Server } from 'http';
import { EventEmitter } from 'events';
import { beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Request, Response } from 'express';
import { configureLogger } from './config/logger';
import { requestContext } from './middlewares/request-context.middleware';

type PerformShutdown = typeof import('./app')['performShutdown'];

let performShutdown: PerformShutdown;
let writeSpy: MockInstance<typeof process.stdout.write>;

function createServer() {
  const server = {
    close: vi.fn((callback: () => void) => {
      callback();
      return server;
    }),
    closeIdleConnections: vi.fn(),
    closeAllConnections: vi.fn(),
  };
  return server as unknown as Server & typeof server;
}

function createActiveRequest() {
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200,
    writableFinished: false,
    setHeader: vi.fn(),
  });
  const req = {
    method: 'GET',
    path: '/api/v1/files/bitstream-id/download',
    headers: {},
    header: () => undefined,
  } as unknown as Request;

  requestContext(req, res as unknown as Response, vi.fn());
  return res;
}

beforeAll(async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unior:secret@localhost:5432/unior_repo?schema=public',
    JWT_SECRET: 'a1b2c3d4'.repeat(8),
    JWT_REFRESH_SECRET: 'e5f6g7h8'.repeat(8),
  });
  ({ performShutdown } = await import('./app.js'));
});

beforeEach(() => {
  configureLogger('info');
  writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

describe('performShutdown', () => {
  it('closes the server, disconnects Prisma and exits cleanly after draining', async () => {
    const server = createServer();
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();

    await performShutdown({
      server,
      signal: 'SIGTERM',
      timeoutMs: 1000,
      disconnect,
      exit,
    });

    expect(server.close).toHaveBeenCalledTimes(1);
    expect(server.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(server.closeAllConnections).not.toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);

    const events = writeSpy.mock.calls.map((call) => JSON.parse(String(call[0])));
    expect(events.some((entry) => entry.event === 'shutdown.started')).toBe(true);
    expect(events.some((entry) => entry.event === 'shutdown.completed' && entry.drained === true)).toBe(true);
  });

  it('force-closes connections when a PDF download exceeds the drain timeout', async () => {
    const activeResponse = createActiveRequest();
    const server = createServer();
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();

    await performShutdown({
      server,
      signal: 'SIGTERM',
      timeoutMs: 20,
      disconnect,
      exit,
    });

    expect(server.closeAllConnections).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);

    activeResponse.emit('finish');
  });
});
