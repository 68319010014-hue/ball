import type { Request, Response } from 'express';
import { currentUser } from '../middleware/authenticate.js';
import * as users from '../services/users.service.js';

export const list = async (req: Request, res: Response) => {
  res.json(await users.listUsers(req.valid.query));
};
export const technicians = async (_req: Request, res: Response) => {
  res.json(await users.listTechnicians());
};
export const get = async (req: Request, res: Response) => {
  res.json(await users.getUser(req.valid.params.id));
};
export const setRole = async (req: Request, res: Response) => {
  res.json(await users.setRole(currentUser(req).id, req.valid.params.id, req.body.role));
};
export const setStatus = async (req: Request, res: Response) => {
  res.json(await users.setStatus(currentUser(req).id, req.valid.params.id, req.body.isActive));
};
export const resetPassword = async (req: Request, res: Response) => {
  res.json(await users.resetPassword(req.valid.params.id));
};
