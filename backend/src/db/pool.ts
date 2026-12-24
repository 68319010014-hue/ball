import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { buildPgConfig } from './connection.js';

/**
 * Connection pool ของทั้งแอป — สร้างตอนใช้งานครั้งแรก (lazy) แล้วใช้ซ้ำ
 *
 * บน Vercel (serverless) แต่ละ instance เปิดแค่ 1 connection พอ เพราะ Supabase pooler (Transaction mode)
 * รวม connection ให้เราอยู่แล้ว; ในเครื่องใช้ 10
 */
let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      ...buildPgConfig(env.DATABASE_URL),
      max: env.DB_POOL_MAX ?? (process.env.VERCEL ? 1 : 10),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
    // กัน process ตายเมื่อ connection ที่ว่างอยู่ถูกตัด
    pool.on('error', (err) => logger.error({ err }, 'pg pool error'));
  }
  return pool;
}

export function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
) {
  return getPool().query<T>(text, params);
}

/**
 * ทำหลายคำสั่งเป็น "ก้อนเดียว" — สำเร็จหมดหรือยกเลิกหมด (BEGIN / COMMIT / ROLLBACK)
 * ใช้ตอนรับงาน, เปลี่ยนสถานะ + เขียน audit log, ออกเลข ticket ฯลฯ
 *
 *   await withTransaction(async (client) => {
 *     await client.query('UPDATE ...');
 *     await client.query('INSERT ...');
 *   });
 */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
