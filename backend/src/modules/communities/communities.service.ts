import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../shared/errors';
import { slugify } from '../../shared/slug';
import { CreateCommunityDto, ListCommunitiesDto, UpdateCommunityDto } from './communities.dto';

export class CommunitiesService {
  async list(query: ListCommunitiesDto) {
    const where: Prisma.CommunityWhereInput = {};
    if (query.active !== 'all') where.isActive = query.active !== 'false';
    if (!query.includeParents) where.children = { none: {} };
    if (query.parentId !== undefined) where.parentId = query.parentId;
    return prisma.community.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { collections: true, children: true } } },
    });
  }

  async getById(id: string) {
    const community = await prisma.community.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, name: true } },
        children: { orderBy: { sortOrder: 'asc' } },
        collections: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!community) throw new NotFoundError('Comunidad no encontrada');
    return community;
  }

  async create(dto: CreateCommunityDto) {
    const slug = slugify(dto.name);
    const exists = await prisma.community.findFirst({ where: { slug, parentId: dto.parentId ?? null } });
    if (exists) throw new AppError('Ya existe una comunidad con ese nombre en este nivel', 409, 'DUPLICATE_SLUG');
    return prisma.community.create({
      data: {
        name: dto.name,
        slug,
        parentId: dto.parentId ?? null,
        shortDescription: dto.shortDescription,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async update(id: string, dto: UpdateCommunityDto) {
    await this.getById(id);
    return prisma.community.update({
      where: { id },
      data: {
        name: dto.name,
        slug: dto.name ? slugify(dto.name) : undefined,
        parentId: dto.parentId,
        shortDescription: dto.shortDescription,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async remove(id: string) {
    const community = await prisma.community.findUnique({
      where: { id },
      include: { _count: { select: { collections: true, children: true } } },
    });
    if (!community) throw new NotFoundError('Comunidad no encontrada');
    if (community._count.collections > 0 || community._count.children > 0) {
      throw new AppError('La comunidad tiene categorías o colecciones asociadas', 409, 'COMMUNITY_HAS_REFERENCES');
    }
    await prisma.community.delete({ where: { id } });
  }
}
