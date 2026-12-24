import type { RequestHandler } from 'express';
import { query } from '../db/pool.js';
import type { Role } from '../domain/types.js';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/jwt.js';

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
}

/**
 * ตรวจว่าล็อกอินอยู่ไหม: อ่าน access token จาก header "Authorization: Bearer <token>"
 * แล้ว "อ่านผู้ใช้จาก DB ทุกครั้ง" (1 query) → เปลี่ยน role / deactivate มีผลทันที
 *
 * options.allowPasswordChangeRequired: อนุญาตให้ผู้ใช้ที่ถูกบังคับเปลี่ยนรหัสผ่านเข้ามาได้
 * (ใช้กับ /auth/me, /auth/change-password, /auth/logout เท่านั้น)
 */
export function authenticate(
  options: { allowPasswordChangeRequired?: boolean } = {},
): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw AppError.unauthorized('ต้องเข้าสู่ระบบ');

    const userId = await verifyAccessToken(token);
    if (!userId) throw AppError.unauthorized('Token ไม่ถูกต้องหรือหมดอายุ');

    const { rows } = await query<UserRow>(
      'SELECT id, email, full_name, role, is_active, must_change_password FROM users WHERE id = $1',
      [userId],
    );
    const user = rows[0];
    if (!user || !user.is_active) throw AppError.unauthorized('บัญชีนี้ใช้งานไม่ได้');

    if (user.must_change_password && !options.allowPasswordChangeRequired) {
      throw new AppError(403, 'Password Change Required', 'ต้องเปลี่ยนรหัสผ่านก่อนใช้งานต่อ', {
        code: 'password_change_required',
      });
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      mustChangePassword: user.must_change_password,
    };
    next();
  };
}

/** จำกัดให้เฉพาะ role ที่ระบุ (ใช้หลัง authenticate เสมอ) */
export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw AppError.forbidden('คุณไม่มีสิทธิ์ใช้งานส่วนนี้');
    }
    next();
  };
}

/** ดึง user ที่ล็อกอินแล้ว (ใช้ใน controller หลัง authenticate) */
export function currentUser(req: Express.Request) {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
