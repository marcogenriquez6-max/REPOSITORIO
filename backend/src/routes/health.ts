import { Request, Response } from 'express';
import { pingDatabase } from '../config/prisma';
import { isInternalAddress } from '../config/security';

const SERVICE_NAME = 'unior-repositorio-api';

export function livenessHandler(_req: Request, res: Response) {
  res.json({
    success: true,
    status: 'ok',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
}

export async function readinessHandler(_req: Request, res: Response) {
  try {
    await pingDatabase();
    res.json({
      success: true,
      status: 'ready',
      checks: { database: 'ok' },
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      status: 'not_ready',
      checks: { database: 'error' },
      timestamp: new Date().toISOString(),
    });
  }
}

export async function diagnosticsHandler(req: Request, res: Response) {
  const address = req.ip || req.socket.remoteAddress;
  if (!isInternalAddress(address)) {
    return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Ruta no encontrada' });
  }

  const startedAt = Date.now();
  try {
    await pingDatabase();
    return res.json({
      success: true,
      status: 'ok',
      checks: { database: 'ok', latencyMs: Date.now() - startedAt },
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({
      success: false,
      status: 'error',
      checks: { database: 'error', latencyMs: Date.now() - startedAt },
      timestamp: new Date().toISOString(),
    });
  }
}
