import type { Server } from 'http';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { connectDatabase, prisma } from './config/prisma';
import { configureLogger, logger } from './config/logger';
import apiRouter from './routes';
import { errorHandler, notFound } from './middlewares/error.middleware';
import { getActiveRequestCount, requestContext, waitForDrain } from './middlewares/request-context.middleware';

(BigInt.prototype as any).toJSON = function toJSON() { return this.toString(); };

configureLogger(env.logLevel);

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(requestContext);
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
  contentSecurityPolicy: {
    directives: {
      frameSrc: ["'self'", 'blob:'],
    },
  },
}));
app.use(cors({ origin: env.corsOrigins, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// Storage is NEVER served statically; bitstreams must be downloaded via authorized endpoints.
app.use(`${env.apiPrefix}/auth`, rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false }));

app.use(env.apiPrefix, apiRouter);

const frontendRoot = path.resolve(process.cwd(), 'frontend-dist');
if (fs.existsSync(frontendRoot)) {
  app.get('/.well-known/ard.json', (_req, res) => {
    res.type('application/json').sendFile(path.join(frontendRoot, '.well-known', 'ard.json'));
  });
  app.get('/.well-known/ai-catalog.json', (_req, res) => {
    res.type('application/json').sendFile(path.join(frontendRoot, '.well-known', 'ai-catalog.json'));
  });
  app.use(express.static(frontendRoot));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith(env.apiPrefix)) return next();
    res.sendFile(path.join(frontendRoot, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

interface ShutdownOptions {
  server?: Server;
  signal: string;
  timeoutMs: number;
  disconnect: () => Promise<void>;
  exit?: () => void;
}

export async function performShutdown({ server, signal, timeoutMs, disconnect, exit }: ShutdownOptions) {
  logger.info('shutdown.started', { signal, activeRequests: getActiveRequestCount() });

  const closed = server
    ? new Promise<void>((resolve) => { server.close(() => resolve()); })
    : Promise.resolve();
  server?.closeIdleConnections?.();

  const drained = await waitForDrain(timeoutMs);
  if (!drained) {
    logger.warn('shutdown.drain_timeout', { signal, timeoutMs, activeRequests: getActiveRequestCount() });
    server?.closeAllConnections?.();
  }

  await closed;
  await disconnect();
  logger.info('shutdown.completed', { signal, drained });

  if (exit) exit();
  else process.exitCode = 0;
}

async function bootstrap() {
  try {
    await connectDatabase();
    const server = app.listen(env.port, () => {
      logger.info('server.started', { port: env.port, apiPrefix: env.apiPrefix });
    });

    let shuttingDown = false;
    const handleSignal = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      void performShutdown({
        server,
        signal,
        timeoutMs: env.shutdownDrainTimeoutMs,
        disconnect: () => prisma.$disconnect(),
      });
    };

    process.once('SIGTERM', () => handleSignal('SIGTERM'));
    process.once('SIGINT', () => handleSignal('SIGINT'));
  } catch (err) {
    logger.error('server.start_failed', { error: err });
    await prisma.$disconnect();
    process.exit(1);
  }
}

if (require.main === module) {
  void bootstrap();
}

export default app;
