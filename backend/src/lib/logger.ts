import pino from 'pino';
import { env } from '../config/env.js';

/**
 * logger แบบมีโครงสร้าง (JSON หนึ่งบรรทัดต่อหนึ่งเหตุการณ์) — เครื่องมือ log บน production อ่านและค้นได้ง่าย
 * ตอนพัฒนาในเครื่อง (npm run dev) ใช้ pino-pretty ให้อ่านด้วยตาง่าย
 */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  // ห้ามให้ความลับหลุดลง log
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  ...(env.NODE_ENV === 'development' && {
    transport: { target: 'pino-pretty', options: { colorize: true } },
  }),
});
