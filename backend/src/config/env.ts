import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

/**
 * อ่านและตรวจค่าใน .env ครั้งเดียวตอนเริ่มโปรแกรม (fail fast)
 * ถ้าค่าขาดหรือผิดรูปแบบ แอปจะไม่ยอมเริ่ม และบอกว่าตัวแปรไหนผิด — ดีกว่าไปพังกลางทางตอนมีคนใช้งาน
 *
 * ที่มาของค่า:
 *  - ในเครื่อง: ไฟล์ backend/.env (dotenv อ่านเข้า process.env)
 *  - บน Vercel: Project > Settings > Environment Variables (Vercel ใส่เข้า process.env ให้เอง)
 */
loadDotenv({ quiet: true });

// ตัวแปรที่ไม่ได้ตั้ง หรือเป็นค่าว่าง ให้ถือว่า "ไม่มี"
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);
const optionalString = (schema: z.ZodString) => z.preprocess(blankToUndefined, schema.optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // จำเป็นตั้งแต่ตอนนี้: ทุก endpoint ต้องใช้ DB
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'ต้องขึ้นต้นด้วย postgresql://'),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // ค่าใช้ปรับแต่ง: จำนวน connection สูงสุด (เทสต์/DB จำลองใช้ 1) และความหนักของ bcrypt (เทสต์ใช้ต่ำเพื่อให้เร็ว)
  DB_POOL_MAX: z.coerce.number().int().positive().optional(),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),

  // JWT_SECRET จำเป็น (ใช้เซ็น access token); ตัวอื่นเป็น optional จนกว่าฟีเจอร์นั้นจะถูกเรียกใช้
  JWT_SECRET: z.string().min(32, 'ต้องยาวอย่างน้อย 32 ตัวอักษร'),
  CRON_SECRET: optionalString(z.string().min(16, 'ต้องยาวอย่างน้อย 16 ตัวอักษร')),
  SUPABASE_URL: optionalString(z.string().url()),
  SUPABASE_SERVICE_ROLE_KEY: optionalString(z.string()),
  SUPABASE_STORAGE_BUCKET: z.string().default('ticket-attachments'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // แสดงเฉพาะ "ชื่อตัวแปร + เหตุผล" ไม่แสดงค่า (กันความลับหลุดลง log)
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`ค่าใน .env / Environment Variables ไม่ถูกต้อง:\n${lines.join('\n')}`);
  }
  return result.data;
}

export const env = loadEnv();
