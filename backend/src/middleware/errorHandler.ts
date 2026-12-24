import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

/**
 * รูปแบบ error มาตรฐาน RFC 9457 "Problem Details for HTTP APIs"
 * Content-Type: application/problem+json
 *   { type, title, status, detail, instance, requestId, errors? }
 */
function sendProblem(
  res: Parameters<ErrorRequestHandler>[2],
  req: Parameters<ErrorRequestHandler>[1],
  status: number,
  title: string,
  detail?: string,
  extra: Record<string, unknown> = {},
) {
  res
    .status(status)
    .type('application/problem+json')
    .json({
      type: 'about:blank',
      title,
      status,
      ...(detail && { detail }),
      instance: req.originalUrl,
      requestId: req.id,
      ...extra,
    });
}

/** path ที่ไม่มี route รองรับ → 404 แบบเดียวกับ error อื่น */
export const notFoundHandler: RequestHandler = (req, res) => {
  sendProblem(res, req, 404, 'Not Found', `ไม่พบ ${req.method} ${req.path}`);
};

/** ตัวจัดการ error ตัวสุดท้ายของแอป (Express รู้ว่าเป็น error handler เพราะมี 4 พารามิเตอร์) */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  // 1) ข้อมูลที่ส่งมาไม่ผ่าน Zod → 422 พร้อมบอกว่าฟิลด์ไหนผิด
  if (err instanceof ZodError) {
    sendProblem(res, req, 422, 'Unprocessable Content', 'ข้อมูลที่ส่งมาไม่ถูกต้อง', {
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
    return;
  }

  // 2) error ที่เราตั้งใจโยน
  if (err instanceof AppError) {
    sendProblem(res, req, err.status, err.title, err.message, err.extra);
    return;
  }

  // 3) error ของ Express เอง เช่น JSON พังรูปแบบ (มี status 4xx ติดมา)
  const status = (err as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    sendProblem(res, req, status, 'Bad Request', 'คำขอไม่ถูกต้อง (เช่น JSON รูปแบบผิด)');
    return;
  }

  // 4) บั๊กที่ไม่ได้คาดไว้ → log เต็ม ๆ ฝั่งเซิร์ฟเวอร์ แต่ตอบผู้ใช้แค่ข้อความกลาง ๆ ไม่เปิดเผยรายละเอียดภายใน
  req.log.error({ err }, 'unhandled error');
  sendProblem(res, req, 500, 'Internal Server Error', 'เกิดข้อผิดพลาดภายในระบบ');
};
