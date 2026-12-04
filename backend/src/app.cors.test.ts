import http, { IncomingHttpHeaders } from 'http';
import { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type ExpressApp = typeof import('./app')['default'];

let app: ExpressApp;
let server: http.Server;
let port: number;

function preflight(origin: string): Promise<{ status: number | undefined; headers: IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      method: 'OPTIONS',
      path: '/api/v1/auth/login',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
      },
    }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

beforeAll(async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unior:secret@localhost:5432/unior_repo?schema=public',
    JWT_SECRET: 'a1b2c3d4'.repeat(8),
    JWT_REFRESH_SECRET: 'e5f6g7h8'.repeat(8),
    CORS_ORIGIN: 'https://allowed.example,https://admin.example',
    PUBLIC_BASE_URL: 'https://allowed.example',
    LOG_LEVEL: 'error',
  });
  app = (await import('./app.js')).default as unknown as ExpressApp;
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('CORS policy', () => {
  it('allows configured origins with credentials', async () => {
    const response = await preflight('https://admin.example');

    expect(response.headers['access-control-allow-origin']).toBe('https://admin.example');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not emit CORS headers for unknown origins', async () => {
    const response = await preflight('https://unknown.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows the PDF preview blob in frames while keeping embedded objects disabled', async () => {
    const response = await preflight('https://allowed.example');
    const policy = response.headers['content-security-policy'];

    expect(policy).toContain("frame-src 'self' blob:");
    expect(policy).toContain("object-src 'none'");
  });
});
