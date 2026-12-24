/**
 * ตัวรัน migration: ไล่รันไฟล์ .sql ใน database/migrations ตามลำดับชื่อไฟล์
 * เฉพาะไฟล์ที่ยังไม่เคยรัน (จดไว้ในตาราง schema_migrations)
 *
 * หลักการสำคัญ:
 *  - แต่ละไฟล์รันใน transaction ของตัวเอง → ถ้าพังกลางไฟล์ จะย้อนกลับทั้งไฟล์ ไม่ค้างครึ่ง ๆ
 *  - ไฟล์ที่รันไปแล้วห้ามแก้ ถ้าจะเปลี่ยนโครงสร้างให้สร้างไฟล์ใหม่ (เช่น 009_xxx.sql)
 *  - ใช้ advisory lock กันการรันซ้อนกันสองที่พร้อมกัน
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { buildPgConfig } from './connection.js';

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../../database/migrations');
const LOCK_ID = 727_001; // ตัวเลขอะไรก็ได้ ขอแค่ใช้ตัวเดิมทุกครั้ง

/** รัน migration ที่ค้างอยู่ คืนรายชื่อไฟล์ที่เพิ่งรัน */
export async function runMigrations(
  connectionString: string,
  log: (message: string) => void = () => {},
): Promise<string[]> {
  const client = new pg.Client(buildPgConfig(connectionString));
  await client.connect();

  try {
    await client.query('select pg_advisory_lock($1)', [LOCK_ID]);

    await client.query(`
      create table if not exists schema_migrations (
        filename    text primary key,
        applied_at  timestamptz not null default now()
      )
    `);

    const { rows } = await client.query<{ filename: string }>(
      'select filename from schema_migrations',
    );
    const applied = new Set(rows.map((r) => r.filename));

    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    const pending = files.filter((f) => !applied.has(f));

    for (const file of pending) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await client.query('begin');
        await client.query(sql);
        await client.query('insert into schema_migrations (filename) values ($1)', [file]);
        await client.query('commit');
        log(`  ✔ ${file}`);
      } catch (error) {
        await client.query('rollback');
        throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
      }
    }

    return pending;
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    await client.end();
  }
}
