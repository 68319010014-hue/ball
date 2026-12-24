/**
 * ใช้: npm run db:migrate
 * รัน migration ที่ยังไม่เคยรัน (ดูรายละเอียดใน src/db/migrator.ts)
 */
import { config } from 'dotenv';
import { runMigrations } from '../src/db/migrator.js';

config({ quiet: true });

// migrate ใช้ session pooler (MIGRATION_DATABASE_URL) ถ้าไม่มีจึงใช้ DATABASE_URL
const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error('ไม่พบ MIGRATION_DATABASE_URL หรือ DATABASE_URL ในไฟล์ backend/.env');
  process.exit(1);
}

console.log('กำลังรัน migration...');
try {
  const done = await runMigrations(url, console.log);
  console.log(done.length ? `เสร็จ ${done.length} ไฟล์` : 'ฐานข้อมูลเป็นปัจจุบันแล้ว');
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
