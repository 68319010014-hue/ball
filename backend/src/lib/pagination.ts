import { z } from 'zod';

/** query string แบบแบ่งหน้า ใช้เหมือนกันทุก endpoint: ?page=1&pageSize=20 */
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function pageMeta({ page, pageSize }: PaginationQuery, total: number): PageMeta {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export const offsetOf = ({ page, pageSize }: PaginationQuery) => (page - 1) * pageSize;

/** แปลง "true"/"false" จาก query string เป็น boolean (z.coerce.boolean จะถือว่า "false" เป็น true) */
export const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

/** escape ตัวอักษรพิเศษของ LIKE เพื่อค้นหาข้อความตรงตัว */
export const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
