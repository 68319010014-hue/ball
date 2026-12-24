// ใช้ตอนรันในเครื่องเท่านั้น (npm run dev) — บน Vercel ใช้ export default ใน app.ts แทน
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { createApp } from './app.js';

createApp().listen(env.PORT, () => {
  logger.info(`API พร้อมใช้งานที่ http://localhost:${env.PORT} (เอกสาร: /api/docs)`);
});
