import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prisma, transaction, bcryptCompare } = vi.hoisted(() => {
  const bcryptCompare = vi.fn<(password: string | Buffer, hash: string) => Promise<boolean>>();
  const transaction = {
    user: {
      update: vi.fn(),
    },
    refreshSession: {
      create: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  return {
    transaction,
    bcryptCompare,
    prisma: {
      user: {
        findUnique: vi.fn(),
      },
      refreshSession: {
        updateMany: vi.fn(),
      },
      $transaction: vi.fn(),
    },
  };
});

vi.mock('../../config/prisma', () => ({ prisma }));
vi.mock('../../middlewares/auth.middleware', () => ({
  signAccessToken: vi.fn((user: { id: string }) => `access:${user.id}`),
  signRefreshToken: vi.fn((_user: { id: string }, id: string) => `refresh:${id}`),
  verifyRefreshToken: vi.fn((token: string) => ({
    sub: 'user-id',
    type: 'refresh',
    jti: token === 'current-refresh' ? 'current-session' : token.split(':').at(-1),
    exp: 2_000_000_000,
  })),
  verifyRefreshTokenForLogout: vi.fn(() => ({
    sub: 'user-id',
    type: 'refresh',
    jti: 'current-session',
  })),
}));
vi.mock('bcryptjs', () => ({ default: { compare: bcryptCompare } }));

import { UnauthorizedError } from '../../shared/errors';
import { AuthService } from './auth.service';

const service = new AuthService();
const user = {
  id: 'user-id',
  email: 'user@example.edu',
  fullName: 'Test User',
  role: 'DEPOSITANTE',
  isActive: true,
  passwordHash: 'hashed-password',
};

beforeEach(() => {
  vi.clearAllMocks();
  bcryptCompare.mockResolvedValue(true);
  transaction.user.update.mockResolvedValue(user);
  transaction.refreshSession.create.mockResolvedValue({});
  transaction.refreshSession.deleteMany.mockResolvedValue({ count: 0 });
  transaction.refreshSession.updateMany.mockResolvedValue({ count: 1 });
  prisma.refreshSession.updateMany.mockResolvedValue({ count: 1 });
  prisma.$transaction.mockImplementation((callback) => callback(transaction));
});

describe('AuthService refresh sessions', () => {
  it('creates a persisted refresh session on login', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user);

    const result = await service.login({ email: user.email, password: 'password' });

    expect(result.refreshToken).toMatch(/^refresh:/);
    expect(transaction.refreshSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: result.refreshToken.slice('refresh:'.length),
        userId: user.id,
        expiresAt: new Date(2_000_000_000 * 1000),
      }),
    });
  });

  it('rotates a refresh token and rejects its reuse', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user);

    const result = await service.refresh({ refreshToken: 'current-refresh' });

    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'current-session',
        userId: user.id,
        revokedAt: null,
        expiresAt: expect.objectContaining({ gt: expect.any(Date) }),
      }),
      data: { revokedAt: expect.any(Date) },
    });
    expect(result.refreshToken).toMatch(/^refresh:/);

    transaction.refreshSession.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.refresh({ refreshToken: 'current-refresh' })).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('revokes the current refresh session on logout', async () => {
    await service.logout({ refreshToken: 'current-refresh' });

    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'current-session', userId: user.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
