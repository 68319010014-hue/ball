import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { registry } from '../docs/openapi.js';

export const healthRouter = Router();

const HealthResponse = z
  .object({
    status: z.enum(['ok', 'degraded']),
    database: z.enum(['up', 'down']),
    time: z.string().openapi({ description: 'เวลาเซิร์ฟเวอร์ (UTC, ISO 8601)' }),
  })
  .openapi('HealthResponse');

registry.registerPath({
  method: 'get',
  path: '/health',
  tags: ['System'],
  summary: 'ตรวจสุขภาพระบบ (รวมการเชื่อมต่อฐานข้อมูล)',
  responses: {
    200: {
      description: 'ระบบและฐานข้อมูลปกติ',
      content: { 'application/json': { schema: HealthResponse } },
    },
    503: {
      description: 'ต่อฐานข้อมูลไม่ได้',
      content: { 'application/json': { schema: HealthResponse } },
    },
  },
});

/**
 * health check: ใช้ดูว่า "แอปตอบได้" และ "ต่อ DB ได้" หรือไม่
 * (load balancer / monitoring เรียก endpoint แบบนี้เป็นมาตรฐาน)
 */
healthRouter.get('/health', async (req, res) => {
  const time = new Date().toISOString();
  try {
    await query('SELECT 1');
    res.json({ status: 'ok', database: 'up', time });
  } catch (err) {
    req.log.error({ err }, 'health check: database unreachable');
    res.status(503).json({ status: 'degraded', database: 'down', time });
  }
});
