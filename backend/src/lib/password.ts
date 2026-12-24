import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';

/**
 * นโยบายรหัสผ่าน: อย่างน้อย 8 ตัว, มีทั้งตัวอักษรและตัวเลข, ไม่เกิน 72 ไบต์ (ขีดจำกัดของ bcrypt)
 * ใช้ร่วมกับ Zod schema ของสมัครสมาชิก / เปลี่ยนรหัสผ่าน
 */
export const passwordSchema = z
  .string()
  .min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'รหัสผ่านยาวเกินไป (สูงสุด 72 ไบต์)');

/** bcrypt: hash แบบช้าโดยตั้งใจ + ใส่ salt ให้เองในตัว hash → เจาะย้อนกลับยาก */
export const hashPassword = (plain: string) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

/** รหัสผ่านชั่วคราวตอน Admin รีเซ็ต (ไม่มีตัวที่สับสนง่าย เช่น 0/O, 1/l) มีทั้งตัวอักษรและตัวเลขตามนโยบาย */
export function generateTemporaryPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (chars: string) => chars[randomInt(chars.length)] ?? chars[0];
  const parts = [
    pick(letters),
    pick(letters),
    pick(letters),
    pick(letters),
    pick(letters),
    pick(letters),
  ];
  const nums = [pick(digits), pick(digits), pick(digits), pick(digits)];
  return [...parts, ...nums].join('');
}
