import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { logger } from '../lib/logger.js';

/**
 * ติด "เลขอ้างอิง request" (request id) ให้ทุก request และ log ทุกครั้งที่ตอบกลับ
 * - รับ x-request-id จากผู้เรียกถ้ามี ไม่มีก็สร้างใหม่
 * - ส่งกลับไปใน header X-Request-Id และใน error body (ผู้ใช้แจ้งเลขนี้ → ช่างค้น log เจอทันที)
 */
export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers['x-request-id'];
    const id = typeof incoming === 'string' && incoming.length <= 100 ? incoming : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
