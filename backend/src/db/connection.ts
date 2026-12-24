import type { PoolConfig } from 'pg';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/**
 * สร้างค่าตั้งค่าการเชื่อมต่อ Postgres จาก connection string
 *
 * - DB ในเครื่อง/บน CI (localhost): ไม่ใช้ SSL
 * - Supabase: บังคับเข้ารหัสด้วย SSL
 *   ใบรับรองของ Supabase ออกโดย CA ของ Supabase เอง (ไม่ใช่ CA สาธารณะ) Node จึงตรวจสอบไม่ผ่านโดยปริยาย
 *   → ถ้าใส่ DATABASE_CA_CERT (ดาวน์โหลดได้จาก Supabase > Project Settings > Database > SSL)
 *     จะตรวจใบรับรองเต็มรูปแบบ (แนะนำสำหรับ production)
 *   → ถ้าไม่ใส่ ยังเข้ารหัสอยู่ แต่ไม่ตรวจว่าเป็นเซิร์ฟเวอร์ของ Supabase จริง
 */
export function buildPgConfig(connectionString: string): PoolConfig {
  const { hostname } = new URL(connectionString);

  if (LOCAL_HOSTS.has(hostname)) {
    return { connectionString };
  }

  const ca = process.env.DATABASE_CA_CERT;
  return {
    connectionString,
    ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
  };
}
