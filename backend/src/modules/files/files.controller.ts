import { Request, Response, NextFunction } from 'express';
import { FilesService } from './files.service';
import { AppError } from '../../shared/errors';
import { BitstreamBundle } from '@prisma/client';

const service = new FilesService();

export class FilesController {
  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) throw new AppError('No se subió ningún archivo', 400, 'FILE_REQUIRED');
      const bundle = (req.body.bundle || 'ORIGINAL') as BitstreamBundle;
      const data = await service.attachToItem({
        itemId: req.params.itemId || req.params.id,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        file,
        bundle,
        description: req.body.description,
      });
      res.status(201).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async download(req: Request, res: Response, next: NextFunction) {
    try {
      const requester = req.user ? { id: req.user.id, role: req.user.role } : undefined;
      const file = await service.getDownload(req.params.bitstreamId, requester);
      res.setHeader('Content-Type', file.mime);
      res.setHeader('Content-Disposition', `attachment; filename="${file.name.replace(/"/g, '')}"`);
      res.send(file.content);
    } catch (e) { next(e); }
  }

  async preview(req: Request, res: Response, next: NextFunction) {
    try {
      const requester = req.user ? { id: req.user.id, role: req.user.role } : undefined;
      const file = await service.getDownload(req.params.bitstreamId, requester);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${file.name.replace(/"/g, '')}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(file.content);
    } catch (e) { next(e); }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await service.remove(req.params.bitstreamId, { id: req.user!.id, role: req.user!.role });
      res.status(204).send();
    } catch (e) { next(e); }
  }
}
