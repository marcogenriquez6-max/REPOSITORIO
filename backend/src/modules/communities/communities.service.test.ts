import { beforeEach, describe, expect, it, vi } from 'vitest';

const { community } = vi.hoisted(() => ({
  community: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../../config/prisma', () => ({ prisma: { community } }));

import { CommunitiesService } from './communities.service';

const service = new CommunitiesService();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('CommunitiesService', () => {
  it('rejects creation under an inactive parent', async () => {
    community.findUnique.mockResolvedValue({ id: 'parent', isActive: false });

    await expect(service.create({ name: 'Child', parentId: 'parent', sortOrder: 0 }))
      .rejects.toMatchObject({ code: 'INACTIVE_PARENT' });

    expect(community.create).not.toHaveBeenCalled();
  });

  it('rejects moving a community beneath one of its descendants', async () => {
    community.findUnique
      .mockResolvedValueOnce({ id: 'child', parentId: null, slug: 'child' })
      .mockResolvedValueOnce({ id: 'descendant', parentId: 'child', isActive: true });

    await expect(service.update('child', { parentId: 'descendant' }))
      .rejects.toMatchObject({ code: 'COMMUNITY_CYCLE' });

    expect(community.update).not.toHaveBeenCalled();
  });

  it('rejects a duplicate slug at the same hierarchy level', async () => {
    community.findUnique.mockResolvedValue({ id: 'community', parentId: null, slug: 'existing-name' });
    community.findFirst.mockResolvedValue({ id: 'other-community' });

    await expect(service.update('community', { name: 'Existing Name' }))
      .rejects.toMatchObject({ code: 'DUPLICATE_SLUG' });

    expect(community.update).not.toHaveBeenCalled();
  });
});
