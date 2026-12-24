import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/**
 * ตรวจ body / query / params ด้วย Zod ก่อนเข้า controller
 * ผ่าน: ข้อมูลที่แปลงชนิดแล้ว (เช่น "5" → 5) ถูกใส่ใน req.body และ req.valid
 * ไม่ผ่าน: Zod โยน ZodError → errorHandler ตอบ 422 พร้อมบอกว่าฟิลด์ไหนผิด
 *
 * (Express 5: req.query เป็น getter แก้ไม่ได้ จึงเก็บผลไว้ที่ req.valid.query)
 */
export function validate(schemas: {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}): RequestHandler {
  return (req, _res, next) => {
    req.valid = { query: {}, params: {} };
    if (schemas.params) req.valid.params = schemas.params.parse(req.params);
    if (schemas.query) req.valid.query = schemas.query.parse(req.query);
    if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
    next();
  };
}
