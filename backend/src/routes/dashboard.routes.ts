import { Router } from 'express';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { rangeQuery } from '../schemas/dashboard.js';
import * as dashboard from '../services/dashboard.service.js';

export const dashboardRouter = Router();

// ทั้งหมดเป็นของ Admin เท่านั้น
dashboardRouter.use(authenticate(), authorize('admin'), validate({ query: rangeQuery }));

dashboardRouter.get('/summary', async (req, res) => {
  res.json(await dashboard.summary(dashboard.resolveRange(req.valid.query)));
});
dashboardRouter.get('/trend', async (req, res) => {
  res.json(await dashboard.trend(dashboard.resolveRange(req.valid.query)));
});
dashboardRouter.get('/technicians', async (req, res) => {
  res.json(await dashboard.technicians(dashboard.resolveRange(req.valid.query)));
});
dashboardRouter.get('/top-assets', async (req, res) => {
  res.json(await dashboard.topAssets(dashboard.resolveRange(req.valid.query)));
});
