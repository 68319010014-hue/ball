import { Router, type RequestHandler } from 'express';
import * as c from '../controllers/master.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { intIdParam } from '../schemas/common.js';
import * as s from '../schemas/master.js';

export const masterRouter = Router();

const anyUser = authenticate();
const adminOnly = [authenticate(), authorize('admin')];

/** อ่านแบบไม่บังคับล็อกอิน: ถ้ามี token ก็รู้ว่าเป็นใคร (ให้ Admin ขอดูที่ปิดใช้งานได้) */
const optionalAuth: RequestHandler = (req, res, next) =>
  req.headers.authorization ? authenticate()(req, res, next) : next();

// แผนก: ใครก็อ่านได้ (หน้าสมัครสมาชิกต้องใช้)
masterRouter.get(
  '/departments',
  optionalAuth,
  validate({ query: s.includeInactiveQuery }),
  c.departments.list,
);
masterRouter.post(
  '/departments',
  ...adminOnly,
  validate({ body: s.departmentBody }),
  c.departments.create,
);
masterRouter.patch(
  '/departments/:id',
  ...adminOnly,
  validate({ params: intIdParam, body: s.departmentPatch }),
  c.departments.update,
);

masterRouter.get(
  '/categories',
  anyUser,
  validate({ query: s.includeInactiveQuery }),
  c.categories.list,
);
masterRouter.post(
  '/categories',
  ...adminOnly,
  validate({ body: s.categoryBody }),
  c.categories.create,
);
masterRouter.patch(
  '/categories/:id',
  ...adminOnly,
  validate({ params: intIdParam, body: s.categoryPatch }),
  c.categories.update,
);

masterRouter.get(
  '/locations',
  anyUser,
  validate({ query: s.includeInactiveQuery }),
  c.locations.list,
);
masterRouter.post(
  '/locations',
  ...adminOnly,
  validate({ body: s.locationBody }),
  c.locations.create,
);
masterRouter.patch(
  '/locations/:id',
  ...adminOnly,
  validate({ params: intIdParam, body: s.locationPatch }),
  c.locations.update,
);

masterRouter.get('/assets', anyUser, validate({ query: s.listAssetsQuery }), c.assets.list);
masterRouter.get(
  '/assets/:id',
  anyUser,
  authorize('technician', 'admin'),
  validate({ params: intIdParam }),
  c.assets.get,
);
masterRouter.post('/assets', ...adminOnly, validate({ body: s.assetBody }), c.assets.create);
masterRouter.patch(
  '/assets/:id',
  ...adminOnly,
  validate({ params: intIdParam, body: s.assetPatch }),
  c.assets.update,
);

masterRouter.get('/sla-policies', anyUser, c.sla.list);
masterRouter.patch(
  '/sla-policies/:priority',
  ...adminOnly,
  validate({ params: s.slaPriorityParam, body: s.slaPatch }),
  c.sla.update,
);
