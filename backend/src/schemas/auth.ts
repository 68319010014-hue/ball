import { z } from 'zod';
import { passwordSchema } from '../lib/password.js';

const email = z.string().trim().toLowerCase().pipe(z.string().email('รูปแบบอีเมลไม่ถูกต้อง').max(254));

const phone = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{6,20}$/, 'เบอร์โทรไม่ถูกต้อง')
  .nullable()
  .optional();

export const registerBody = z.object({
  email,
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(120),
  phone,
  departmentId: z.number().int().positive().nullable().optional(),
});

export const loginBody = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export const updateMeBody = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone,
    departmentId: z.number().int().positive().nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'ต้องส่งข้อมูลอย่างน้อย 1 ฟิลด์');

export type RegisterBody = z.infer<typeof registerBody>;
export type UpdateMeBody = z.infer<typeof updateMeBody>;
