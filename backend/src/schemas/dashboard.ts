import { z } from 'zod';

/** ช่วงเวลา: ?from=2026-12-01&to=2026-12-22 (วันที่เวลาไทย, ค่าเริ่มต้น = 30 วันล่าสุด) */
export const rangeQuery = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
