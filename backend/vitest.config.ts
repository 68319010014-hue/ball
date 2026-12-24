import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // pool forks ของ Vitest ไม่เสถียรบน Windows (worker เริ่มไม่ขึ้น) → ใช้ threads
    pool: 'threads',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],

    // integration test ใช้ DB ร่วมกัน → รันทีละไฟล์ กันข้อมูลชนกัน
    fileParallelism: false,
  },
});
