import { closePool, query } from '../../src/db/pool.js';
import { hashPassword } from '../../src/lib/password.js';
import type { Role } from '../../src/domain/types.js';

/**
 * ล้างข้อมูลทดสอบ — เก็บเฉพาะข้อมูลตั้งต้นของระบบ (categories, sla_policies ที่ migration สร้าง)
 * ⚠️ ลบข้อมูลทุกตารางที่เหลือของ DB ที่ DATABASE_URL ชี้อยู่ จึงอนุญาตเฉพาะตอนรันเทสต์ (NODE_ENV=test)
 */
export async function resetDb() {
  if (process.env.NODE_ENV !== 'test') throw new Error('resetDb ใช้ได้เฉพาะตอนรันเทสต์');
  await query(`TRUNCATE ticket_events, ticket_attachments, ticket_comments, tickets, ticket_counters,
    assets, locations, refresh_tokens, login_attempts, users, departments RESTART IDENTITY CASCADE`);
  await query(`INSERT INTO sla_policies (priority, response_minutes, resolution_minutes) VALUES
    ('p1', 30, 240), ('p2', 60, 480), ('p3', 240, 1440), ('p4', 480, 2400)
    ON CONFLICT (priority) DO UPDATE SET response_minutes = EXCLUDED.response_minutes,
      resolution_minutes = EXCLUDED.resolution_minutes, updated_by = NULL`);
  // เก็บเฉพาะหมวดหมู่ตั้งต้น 6 อัน (ตัวที่เทสต์เพิ่มเองต้องหายไป)
  await query(
    "DELETE FROM categories WHERE name NOT IN ('Computer','Printer','Network','Projector','Software','Other')",
  );
  await query('UPDATE categories SET is_active = true');
}

export { closePool };

export const TEST_PASSWORD = 'Passw0rd!';

let counter = 0;
export async function createUser(
  role: Role = 'user',
  overrides: {
    email?: string;
    fullName?: string;
    isActive?: boolean;
    mustChangePassword?: boolean;
  } = {},
) {
  counter += 1;
  const email = overrides.email ?? `${role}${counter}@test.local`;
  const { rows } = await query<{ id: string }>(
    `INSERT INTO users (email, password_hash, full_name, role, is_active, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      email,
      await hashPassword(TEST_PASSWORD),
      overrides.fullName ?? `${role} ${counter}`,
      role,
      overrides.isActive ?? true,
      overrides.mustChangePassword ?? false,
    ],
  );
  return { id: rows[0]!.id, email, role, password: TEST_PASSWORD };
}

export async function createLocation(name = 'ห้องทดสอบ 101') {
  counter += 1;
  const { rows } = await query<{ id: number }>(
    `INSERT INTO locations (building, floor, room, name) VALUES ($1, 1, $2, $3) RETURNING id`,
    [`อาคาร ${counter}`, `R${counter}`, name],
  );
  return rows[0]!.id;
}

export async function firstCategoryId() {
  const { rows } = await query<{ id: number }>('SELECT id FROM categories ORDER BY id LIMIT 1');
  return rows[0]!.id;
}
