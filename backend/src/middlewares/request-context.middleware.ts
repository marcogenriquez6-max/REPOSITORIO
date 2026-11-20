import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const ALLOWED_HEADERS = ['content-type', 'user-agent', 'accept', 'x-request-id'];

let activeRequests = 0;
const drainWaiters = new Set<(drained: boolean) => void>();

function releaseWaiters() {
  if (activeRequests > 0) return;
  const waiters = [...drainWaiters];
  drainWaiters.clear();
  waiters.forEach((resolve) => resolve(true));
}

export function getActiveRequestCount() {
  return activeRequests;
}

export function waitForDrain(timeoutMs: number): Promise<boolean> {
  if (activeRequests === 0) return Promise.resolve(true);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (drained: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      drainWaiters.delete(finish);
      resolve(drained);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    drainWaiters.add(finish);
  });
}

function pickHeaders(req: Request) {
  return ALLOWED_HEADERS.reduce<Record<string, string | undefined>>((acc, name) => {
    const value = req.headers[name];
    if (typeof value === 'string') acc[name] = value;
    return acc;
  }, {});
}

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header('x-request-id');
  req.requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);

  const startedAt = Date.now();
  let logged = false;
  let settled = false;

  activeRequests += 1;

  const baseMeta = () => ({
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    headers: pickHeaders(req),
    durationMs: Date.now() - startedAt,
  });

  const settle = () => {
    if (settled) return;
    settled = true;
    activeRequests -= 1;
    releaseWaiters();
  };

  res.on('finish', () => {
    settle();
    if (logged || res.statusCode >= 500) return;
    logged = true;
    logger.info('request.completed', { ...baseMeta(), status: res.statusCode });
  });

  res.on('close', () => {
    settle();
    if (logged || res.writableFinished) return;
    logged = true;
    logger.warn('request.aborted', { ...baseMeta(), status: res.statusCode });
  });

  next();
}
