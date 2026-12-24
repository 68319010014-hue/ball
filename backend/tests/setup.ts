// โหลด .env (ถ้ามี) ก่อน แล้วค่อยเติมค่าเริ่มต้นสำหรับการทดสอบ
// ค่าที่ตั้งผ่าน environment variable ภายนอก (เช่นบน CI) มีสิทธิ์เหนือไฟล์ .env เสมอ (loadEnvFile ไม่ทับค่าที่มีอยู่)
try {
  process.loadEnvFile('.env');
} catch {
  // ไม่มีไฟล์ .env (เช่นบน CI) ก็ไม่เป็นไร
}

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-only-secret-test-only-secret-test-only-secret';
process.env.CRON_SECRET ??= 'test-cron-secret-0123456789';
process.env.BCRYPT_ROUNDS ??= '4'; // ลดความหนักของ bcrypt ให้เทสต์เร็ว
// unit test ไม่แตะ DB แต่ env.ts บังคับให้มี DATABASE_URL (ไม่เคยถูกเชื่อมต่อจริงถ้าไม่เรียก query)
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/postgres';

export {};
