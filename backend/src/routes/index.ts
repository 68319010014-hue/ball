import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { cronRouter } from './cron.routes.js';
import { dashboardRouter } from './dashboard.routes.js';
import { healthRouter } from './health.routes.js';
import { masterRouter } from './master.routes.js';
import { ticketsRouter } from './tickets.routes.js';
import { usersRouter } from './users.routes.js';

/** รวม route ทั้งหมดไว้ที่เดียว — mount ใต้ /api/v1 ใน app.ts */
export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/tickets', ticketsRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/cron', cronRouter);
apiRouter.use(masterRouter);
