import { z } from 'zod';
import { PRIORITIES } from '../domain/types.js';

const text = (max = 200) => z.string().trim().min(1).max(max);
const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const departmentBody = z.object({ name: text(100), isActive: z.boolean().default(true) });
export const departmentPatch = departmentBody.partial();

export const categoryBody = z.object({
  name: text(100),
  description: optionalText().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});
export const categoryPatch = categoryBody.partial();

export const locationBody = z.object({
  building: text(100),
  floor: z.number().int().min(-5).max(100).nullable().optional(),
  room: text(100),
  name: text(150),
  isActive: z.boolean().default(true),
});
export const locationPatch = locationBody.partial();

export const assetBody = z.object({
  assetTag: text(50),
  name: text(150),
  categoryId: z.number().int().positive(),
  brand: optionalText(100).optional(),
  model: optionalText(100).optional(),
  serialNumber: optionalText(100).optional(),
  locationId: z.number().int().positive().nullable().optional(),
  status: z.enum(['active', 'retired']).default('active'),
  purchasedAt: z.string().date().nullable().optional(),
  notes: optionalText(1000).optional(),
});
export const assetPatch = assetBody.partial();

export const listAssetsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'retired']).optional(),
});

export const includeInactiveQuery = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export const slaPriorityParam = z.object({ priority: z.enum(PRIORITIES) });
export const slaPatch = z
  .object({
    responseMinutes: z.number().int().min(1).max(100_000),
    resolutionMinutes: z.number().int().min(1).max(1_000_000),
  })
  .refine((v) => v.resolutionMinutes >= v.responseMinutes, {
    message: 'เวลาแก้ไขต้องไม่น้อยกว่าเวลาตอบรับ',
    path: ['resolutionMinutes'],
  });
