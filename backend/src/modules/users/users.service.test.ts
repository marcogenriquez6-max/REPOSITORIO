import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prisma, transaction, bcryptHash } = vi.hoisted(() => {
  const bcryptHash = vi.fn<(password: string | Buffer, salt: string | number) => Promise<string>>();
  const transaction = {
    user: {
      update: vi.fn(),
    },
    refreshSession: {
      updateMany: vi.fn(),
    },
  };
  return {
    transaction,
    bcryptHash,
    prisma: {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    },
  };
});

vi.mock('../../config/prisma', () => ({ prisma }));
vi.mock('bcryptjs', () => ({ default: { hash: bcryptHash } }));

import { UsersService } from './users.service';

const service = new UsersService();
const user = {
  id: 'user-id',
  email: 'user@example.edu',
  fullName: 'Test User',
  role: 'DEPOSITANTE',
  isActive: true,
  passwordHash: 'old-hash',
};

beforeEach(() => {
  vi.clearAllMocks();
  bcryptHash.mockResolvedValue('new-hash');
  vi.mocked(prisma.user.findUnique).mockResolvedValue(user);
  transaction.user.update.mockResolvedValue({ ...user, passwordHash: 'new-hash' });
  transaction.refreshSession.updateMany.mockResolvedValue({ count: 1 });
  prisma.$transaction.mockImplementation((callback) => callback(transaction));
});

describe('UsersService password changes', () => {
  it('updates the password and revokes refresh sessions atomically', async () => {
    await service.update(user.id, { password: 'new-password' });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(transaction.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: user.id },
      data: expect.objectContaining({ passwordHash: 'new-hash' }),
    }));
    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('revokes refresh sessions when deactivating an account', async () => {
    await service.update(user.id, { isActive: false });

    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
