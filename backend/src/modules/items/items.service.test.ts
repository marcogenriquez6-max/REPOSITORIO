import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prisma } = vi.hoisted(() => ({
  prisma: {
    item: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    community: { findUnique: vi.fn() },
    userFaculty: { findFirst: vi.fn() },
  },
}));

vi.mock('../../config/prisma', () => ({ prisma }));
vi.mock('../../config/env', () => ({ env: { storageRoot: '/tmp/unior-test-storage' } }));
vi.mock('../../config/multer', () => ({ removeFileSafe: vi.fn() }));

import { ItemsService } from './items.service';

const service = new ItemsService();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ItemsService.getById', () => {
  it('does not include PDF bytes, storage paths, or hashes in public item details', async () => {
    prisma.item.findUnique.mockResolvedValue({
      id: 'public-item',
      status: 'PUBLICADO',
      creatorId: 'owner',
      assignedReviewerId: null,
      collection: { communityId: 'community' },
      viewCount: 0,
      metadata: [],
      bitstreams: [{
        id: 'public-file',
        filePath: 'originals/document.pdf',
        sha256Hash: 'private-hash',
      }],
      reviewChecks: [],
      observations: [],
      workflowLogs: [],
      assignedReviewer: null,
      creator: { id: 'owner', fullName: 'Autor', email: 'private@example.edu', role: 'DEPOSITANTE' },
    });
    prisma.item.update.mockResolvedValue({});

    const result = await service.getById('public-item');

    expect(result.bitstreams[0]).not.toHaveProperty('content');
    expect(result.bitstreams[0]).not.toHaveProperty('filePath');
    expect(result.bitstreams[0]).not.toHaveProperty('sha256Hash');
    expect(result.creator).toEqual({ id: 'owner', fullName: 'Autor' });
    expect(prisma.item.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        bitstreams: expect.objectContaining({
          select: expect.not.objectContaining({ content: true }),
        }),
      }),
    }));
  });
});
