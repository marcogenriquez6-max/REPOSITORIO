import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { bitstream, prisma, removeFileSafe } = vi.hoisted(() => {
  const bitstream = {
    findUnique: vi.fn(),
    delete: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  };
  const tx = { bitstream };
  return {
    bitstream,
    prisma: {
      $transaction: vi.fn((callback: (transactionClient: { bitstream: typeof bitstream }) => Promise<unknown>) => callback(tx)),
    },
    removeFileSafe: vi.fn(),
  };
});

vi.mock('../../config/prisma', () => ({ prisma }));
vi.mock('../../config/env', () => ({ env: { storageRoot: '/tmp/unior-storage' } }));
vi.mock('../../config/multer', () => ({ removeFileSafe }));

import { FilesService } from './files.service';

const service = new FilesService();
const requester = { id: 'owner', role: 'DEPOSITANTE' };

beforeEach(() => {
  vi.clearAllMocks();
});

function storedFile(overrides: Record<string, unknown> = {}) {
  return {
    id: 'file-id',
    itemId: 'item-id',
    filePath: 'originals/file.pdf',
    bundle: 'ORIGINAL',
    isPrimary: true,
    item: { status: 'BORRADOR', creatorId: requester.id },
    ...overrides,
  };
}

describe('FilesService.remove', () => {
  it('denies deletion by a user who does not own the draft', async () => {
    bitstream.findUnique.mockResolvedValue(storedFile({ item: { status: 'BORRADOR', creatorId: 'another-user' } }));

    await expect(service.remove('file-id', requester)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(bitstream.delete).not.toHaveBeenCalled();
    expect(removeFileSafe).not.toHaveBeenCalled();
  });

  it('rejects paths that escape the storage directory', async () => {
    bitstream.findUnique.mockResolvedValue(storedFile({ filePath: '../outside.pdf' }));

    await expect(service.remove('file-id', requester)).rejects.toMatchObject({ code: 'INVALID_PATH' });

    expect(bitstream.delete).not.toHaveBeenCalled();
    expect(removeFileSafe).not.toHaveBeenCalled();
  });

  it('promotes the newest original when deleting the primary original', async () => {
    bitstream.findUnique.mockResolvedValue(storedFile());
    bitstream.findFirst.mockResolvedValue({ id: 'replacement-id' });

    await service.remove('file-id', requester);

    expect(bitstream.delete).toHaveBeenCalledWith({ where: { id: 'file-id' } });
    expect(bitstream.update).toHaveBeenCalledWith({
      where: { id: 'replacement-id' },
      data: { isPrimary: true },
    });
    expect(removeFileSafe).toHaveBeenCalledWith(path.resolve('/tmp/unior-storage', 'originals/file.pdf'));
  });
});
