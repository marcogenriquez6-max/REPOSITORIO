import { Request, Response, NextFunction } from 'express';
import { CollectionsService } from './collections.service';
import { ForbiddenError } from '../../shared/errors';

const service = new CollectionsService();

export class CollectionsController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.query.active === 'all' && req.user?.role !== 'ADMIN') {
        throw new ForbiddenError('Solo un administrador puede consultar colecciones inactivas');
      }
      res.json({ success: true, data: await service.list(req.query as any) });
    } catch (e) { next(e); }
  }
  async getById(req: Request, res: Response, next: NextFunction) {
    try { res.json({ success: true, data: await service.getById(req.params.id) }); } catch (e) { next(e); }
  }
  async create(req: Request, res: Response, next: NextFunction) {
    try { res.status(201).json({ success: true, data: await service.create(req.body) }); } catch (e) { next(e); }
  }
  async update(req: Request, res: Response, next: NextFunction) {
    try { res.json({ success: true, data: await service.update(req.params.id, req.body) }); } catch (e) { next(e); }
  }
  async remove(req: Request, res: Response, next: NextFunction) {
    try { await service.remove(req.params.id); res.status(204).send(); } catch (e) { next(e); }
  }
}
