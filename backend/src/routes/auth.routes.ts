import { Router } from 'express';
import * as controller from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { changePasswordBody, loginBody, registerBody, updateMeBody } from '../schemas/auth.js';

export const authRouter = Router();

// ใช้ได้โดยไม่ต้องล็อกอิน
authRouter.post('/register', validate({ body: registerBody }), controller.register);
authRouter.post('/login', validate({ body: loginBody }), controller.login);
authRouter.post('/refresh', controller.refresh);

// ล็อกอินแล้ว (อนุญาตแม้ถูกบังคับให้เปลี่ยนรหัสผ่าน)
const allowChange = authenticate({ allowPasswordChangeRequired: true });
authRouter.post('/logout', controller.logout);
authRouter.get('/me', allowChange, controller.me);
authRouter.patch('/me', allowChange, validate({ body: updateMeBody }), controller.updateMe);
authRouter.post(
  '/change-password',
  allowChange,
  validate({ body: changePasswordBody }),
  controller.changePassword,
);
