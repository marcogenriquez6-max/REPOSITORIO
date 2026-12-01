import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../shared/errors';
import { slugify } from '../../shared/slug';
import { CreateCollectionDto, ListCollectionsDto, UpdateCollectionDto } from './collections.dto';

export class CollectionsService {
  async list(query: ListCollectionsDto) {
    const where: Prisma.CollectionWhereInput = {};
    if (query.active !== 'all') where.isActive = query.active !== 'false';
    if (query.communityId) where.communityId = query.communityId;
    return prisma.collection.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { community: { select: { id: true, name: true } }, _count: { select: { items: true } } },
    });
  }

  async getById(id: string) {
    const collection = await prisma.collection.findUnique({
      where: { id },
      include: { community: { select: { id: true, name: true, parentId: true, isActive: true } } },
    });
    if (!collection) throw new NotFoundError('Colección no encontrada');
    return collection;
  }

  async create(dto: CreateCollectionDto) {
    const community = await prisma.community.findUnique({ where: { id: dto.communityId }, select: { id: true, isActive: true } });
    if (!community) throw new NotFoundError('Comunidad no encontrada');
    if (!community.isActive) throw new AppError('No se puede crear una colección dentro de una comunidad inactiva', 409, 'INACTIVE_PARENT');
    const slug = slugify(dto.name);
    const exists = await prisma.collection.findFirst({ where: { slug, communityId: dto.communityId } });
    if (exists) throw new AppError('Ya existe una colección con ese nombre en la comunidad', 409, 'DUPLICATE_SLUG');
    return prisma.collection.create({
      data: {
        name: dto.name,
        slug,
        communityId: dto.communityId,
        shortDescription: dto.shortDescription,
        licenseText: dto.licenseText,
        workflowEnabled: dto.workflowEnabled,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async update(id: string, dto: UpdateCollectionDto) {
    const current = await this.getById(id);
    const slug = dto.name ? slugify(dto.name) : current.slug;
    if (dto.name) {
      const duplicate = await prisma.collection.findFirst({
        where: { id: { not: id }, communityId: current.communityId, slug },
        select: { id: true },
      });
      if (duplicate) throw new AppError('Ya existe una colección con ese nombre en la comunidad', 409, 'DUPLICATE_SLUG');
    }
    if (dto.isActive === true && !current.community.isActive) {
      throw new AppError('No se puede activar una colección dentro de una comunidad inactiva', 409, 'INACTIVE_PARENT');
    }
    return prisma.collection.update({
      where: { id },
      data: {
        name: dto.name,
        slug: dto.name ? slug : undefined,
        shortDescription: dto.shortDescription,
        licenseText: dto.licenseText,
        workflowEnabled: dto.workflowEnabled,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async remove(id: string) {
    const collection = await prisma.collection.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!collection) throw new NotFoundError('Colección no encontrada');
    if (collection._count.items > 0) {
      throw new AppError('La colección tiene documentos asociados', 409, 'COLLECTION_HAS_ITEMS');
    }
    await prisma.collection.delete({ where: { id } });
  }
}
