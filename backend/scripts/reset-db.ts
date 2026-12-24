import { createInterface } from 'node:readline/promises';
import { config } from 'dotenv';
import { Client } from 'pg';
import { buildPgConfig } from '../src/db/connection.js';
import { seedDatabase } from './seed.js';
import { DEMO_DOMAIN, DEMO_PASSWORD } from './seed-data/thai.js';

/**
 * ล้างข้อมูลทุกตาราง (เก็บโครงสร้าง + ข้อมูลตั้งต้นของหมวดหมู่/SLA) แล้ว seed ข้อมูล demo ใหม่
 * ⚠️ ข้อมูลที่มีอยู่ทั้งหมดจะหาย จึงถามยืนยันและไม่ยอมรันเมื่อ NODE_ENV=production
 */
config({ quiet: true });

if (process.env.NODE_ENV === 'production') {
  console.error('ไม่อนุญาตให้รัน db:reset เมื่อ NODE_ENV=production');
  process.exit(1);
}
const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error('ไม่พบ MIGRATION_DATABASE_URL หรือ DATABASE_URL ใน .env');
  process.exit(1);
}

const host = new URL(url).hostname;
const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`จะล้างข้อมูลทั้งหมดใน ${host} แล้ว seed ใหม่ พิมพ์ reset เพื่อยืนยัน: `);
rl.close();
if (answer.trim() !== 'reset') {
  console.log('ยกเลิก');
  process.exit(0);
}

const client = new Client(buildPgConfig(url));
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(`TRUNCATE ticket_events, ticket_attachments, ticket_comments, tickets, ticket_counters,
    assets, locations, refresh_tokens, login_attempts, users, departments RESTART IDENTITY CASCADE`);
  // TRUNCATE ... CASCADE ลามไปตาราง sla_policies ด้วย (มี FK updated_by → users) จึงใส่เกณฑ์ SLA ตั้งต้นกลับ
  await client.query(`INSERT INTO sla_policies (priority, response_minutes, resolution_minutes) VALUES
    ('p1', 30, 240), ('p2', 60, 480), ('p3', 240, 1440), ('p4', 480, 2400)
    ON CONFLICT (priority) DO NOTHING`);
  const result = await seedDatabase(client);
  await client.query('COMMIT');
  console.log(`✔ เสร็จแล้ว: สร้าง ticket ${result.tickets} ใบ`);
  console.log(`  ล็อกอินทดสอบ: admin@${DEMO_DOMAIN} / tech1@${DEMO_DOMAIN} / user01@${DEMO_DOMAIN}`);
  console.log(`  รหัสผ่านของทุกบัญชี demo: ${DEMO_PASSWORD}`);
} catch (err) {
  await client.query('ROLLBACK');
  throw err;
} finally {
  await client.end();
}
