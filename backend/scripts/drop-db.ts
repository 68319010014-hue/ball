/**
 * ใช้: npm run db:drop
 * ล้าง DB ให้ว่าง (รัน database/dev/drop_all.sql) — สำหรับ DB พัฒนา/สาธิตเท่านั้น
 * ก่อนลบจะแสดงชื่อเซิร์ฟเวอร์และให้พิมพ์ยืนยัน กันลบผิด DB
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { config } from 'dotenv';
import pg from 'pg';
import { buildPgConfig } from '../src/db/connection.js';

config({ quiet: true });

if (process.env.NODE_ENV === 'production') {
  console.error('ห้ามรัน db:drop เมื่อ NODE_ENV=production');
  process.exit(1);
}

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error('ไม่พบ MIGRATION_DATABASE_URL หรือ DATABASE_URL ในไฟล์ backend/.env');
  process.exit(1);
}

const { hostname, username } = new URL(url);
console.log('⚠️  กำลังจะลบตารางและข้อมูลทั้งหมดใน:');
console.log(`    server: ${hostname}`);
console.log(`    user:   ${username}`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('พิมพ์ drop เพื่อยืนยัน (อย่างอื่น = ยกเลิก): ');
rl.close();

if (answer.trim() !== 'drop') {
  console.log('ยกเลิกแล้ว ไม่มีอะไรถูกลบ');
  process.exit(0);
}

const sqlFile = path.resolve(import.meta.dirname, '../../database/dev/drop_all.sql');
const client = new pg.Client(buildPgConfig(url));
await client.connect();
try {
  await client.query(await readFile(sqlFile, 'utf8'));
  console.log('ล้าง DB เรียบร้อย — สร้างใหม่ด้วย: npm run db:migrate');
} finally {
  await client.end();
}
