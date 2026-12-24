import type { Request, Response } from 'express';
import { currentUser } from '../middleware/authenticate.js';
import * as master from '../services/master.service.js';

const created = (res: Response, body: unknown) => res.status(201).json(body);

export const departments = {
  list: async (req: Request, res: Response) => {
    // คนทั่วไปเห็นเฉพาะที่เปิดใช้งาน; Admin ขอดูทั้งหมดได้
    const all = req.valid.query.includeInactive && req.user?.role === 'admin';
    res.json(await master.listDepartments(all));
  },
  create: async (req: Request, res: Response) =>
    created(res, await master.createDepartment(req.body)),
  update: async (req: Request, res: Response) =>
    res.json(await master.updateDepartment(req.valid.params.id, req.body)),
};

export const categories = {
  list: async (req: Request, res: Response) => {
    const all = req.valid.query.includeInactive && req.user?.role === 'admin';
    res.json(await master.listCategories(all));
  },
  create: async (req: Request, res: Response) =>
    created(res, await master.createCategory(req.body)),
  update: async (req: Request, res: Response) =>
    res.json(await master.updateCategory(req.valid.params.id, req.body)),
};

export const locations = {
  list: async (req: Request, res: Response) => {
    const all = req.valid.query.includeInactive && req.user?.role === 'admin';
    res.json(await master.listLocations(all));
  },
  create: async (req: Request, res: Response) =>
    created(res, await master.createLocation(req.body)),
  update: async (req: Request, res: Response) =>
    res.json(await master.updateLocation(req.valid.params.id, req.body)),
};

export const assets = {
  list: async (req: Request, res: Response) => {
    const restricted = currentUser(req).role === 'user';
    res.json(await master.listAssets(req.valid.query, restricted));
  },
  get: async (req: Request, res: Response) =>
    res.json(await master.getAssetWithHistory(req.valid.params.id)),
  create: async (req: Request, res: Response) => created(res, await master.createAsset(req.body)),
  update: async (req: Request, res: Response) =>
    res.json(await master.updateAsset(req.valid.params.id, req.body)),
};

export const sla = {
  list: async (_req: Request, res: Response) => res.json(await master.listSlaPolicies()),
  update: async (req: Request, res: Response) =>
    res.json(
      await master.updateSlaPolicy(req.valid.params.priority, req.body, currentUser(req).id),
    ),
};
