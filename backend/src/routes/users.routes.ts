import { Router } from 'express';
import * as controller from '../controllers/users.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { uuidParam } from '../schemas/common.js';
import { listUsersQuery, setRoleBody, setStatusBody } from '../schemas/users.js';

export const usersRouter = Router();

// ทั้งหมดเป็นของ Admin เท่านั้น
usersRouter.use(authenticate(), authorize('admin'));

usersRouter.get('/', validate({ query: listUsersQuery }), controller.list);
usersRouter.get('/technicians', controller.technicians); // ต้องอยู่ก่อน /:id
usersRouter.get('/:id', validate({ params: uuidParam }), controller.get);
usersRouter.patch(
  '/:id/role',
  validate({ params: uuidParam, body: setRoleBody }),
  controller.setRole,
);
usersRouter.patch(
  '/:id/status',
  validate({ params: uuidParam, body: setStatusBody }),
  controller.setStatus,
);
usersRouter.post('/:id/reset-password', validate({ params: uuidParam }), controller.resetPassword);
