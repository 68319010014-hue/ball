import type { Role } from '../domain/types.js';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      /** ใส่โดย middleware authenticate */
      user?: AuthUser;
      /** ข้อมูลที่ผ่านการตรวจด้วย Zod แล้ว (ใส่โดย middleware validate) */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      valid: { query: any; params: any };
    }
  }
}
