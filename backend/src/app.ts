import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import helmetImport from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import './docs/paths.js'; // ลงทะเบียน endpoint ทั้งหมดเข้าเอกสาร Swagger
import { buildOpenApiDocument } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { httpLogger } from './middleware/httpLogger.js';
import { apiRouter } from './routes/index.js';

// helmet v9 มี type แยก ESM/CJS ที่ TypeScript ตีความต่างกันระหว่างเครื่องกับ Vercel
// จึงระบุชนิดฟังก์ชันเอง และรองรับทั้งกรณี default เป็นตัวฟังก์ชันเลย หรืออยู่ใน .default
const helmet = ((helmetImport as unknown as { default?: unknown }).default ??
  helmetImport) as unknown as (options?: object) => RequestHandler;

/**
 * สร้าง Express app (ยังไม่ listen)
 * แยกการ "สร้าง app" ออกจากการ "เปิด port" เพื่อให้:
 *  - ใช้ app เดียวกันได้ทั้งตอนรันในเครื่อง (server.ts), บน Vercel และตอนทดสอบ (Supertest)
 *
 * ลำดับ middleware สำคัญ: ทำงานจากบนลงล่าง ตามลำดับที่เขียน
 */
export function createApp() {
  const app = express();

  // อยู่หลัง proxy ของ Vercel → เชื่อ header X-Forwarded-* 1 ชั้น (ให้ req.ip เป็น IP จริงของผู้ใช้)
  app.set('trust proxy', 1);

  app.use(httpLogger);

  // เอกสาร API (Swagger UI) — วางก่อน helmet เพราะ CSP เข้มของ helmet จะบล็อกสคริปต์ของหน้า Swagger
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(buildOpenApiDocument()));

  app.use(helmet()); // header ความปลอดภัยมาตรฐาน
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true })); // credentials: ให้ส่ง cookie ได้
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler); // ต้องอยู่ท้ายสุดเสมอ

  return app;
}

// Vercel (โหมด Express) หาไฟล์ทางเข้าตามชื่อ (app.ts / index.ts / server.ts)
// แล้วต้องการ "export default" ตัว app โดยตรง จึงต้องมีบรรทัดนี้
// บน Vercel ไม่เรียก app.listen() — Vercel เรียก app เป็นฟังก์ชันรับ request ให้เอง
export default createApp();
