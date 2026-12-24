import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { autoCloseResolved } from '../services/cron.service.js';

export const cronRouter = Router();

/**
 * Vercel Cron เรียก GET พร้อม header "Authorization: Bearer <CRON_SECRET>" (ถ้าตั้ง env CRON_SECRET ไว้)
 * ตรวจ secret ก่อนทำงาน เพื่อกันคนนอกเรียกปิดงานเอง
 */
cronRouter.get('/auto-close', async (req, res) => {
  if (!env.CRON_SECRET) throw new AppError(503, 'Service Unavailable', 'ยังไม่ได้ตั้งค่า CRON_SECRET');
  const given = Buffer.from(req.headers.authorization ?? '');
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw AppError.unauthorized('Cron secret ไม่ถูกต้อง');
  }
  res.json(await autoCloseResolved());
});
