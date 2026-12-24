import { query, withTransaction } from '../db/pool.js';
import { AppError } from '../lib/errors.js';
import { likePattern, offsetOf, pageMeta, type PaginationQuery } from '../lib/pagination.js';
import { generateTemporaryPassword, hashPassword } from '../lib/password.js';
import type { Role } from '../domain/types.js';

/** จัดการผู้ใช้ (Admin) — ไม่มีการลบ มีแค่ปิดการใช้งาน เพื่อเก็บประวัติไว้ */

const USER_SELECT = `
  SELECT u.id, u.email, u.full_name AS "fullName", u.phone, u.department_id AS "departmentId",
         d.name AS "departmentName", u.role, u.is_active AS "isActive",
         u.must_change_password AS "mustChangePassword", u.last_login_at AS "lastLoginAt",
         u.created_at AS "createdAt"
  FROM users u LEFT JOIN departments d ON d.id = u.department_id`;

const ACTIVE_STATUSES = "('assigned', 'in_progress', 'on_hold')";

export async function listUsers(
  f: PaginationQuery & {
    q?: string | undefined;
    role?: Role | undefined;
    status?: 'active' | 'inactive' | undefined;
  },
) {
  const where: string[] = [];
  const values: unknown[] = [];
  if (f.role) {
    values.push(f.role);
    where.push(`u.role = $${values.length}`);
  }
  if (f.status) where.push(`u.is_active = ${f.status === 'active'}`);
  if (f.q) {
    values.push(likePattern(f.q));
    where.push(`(u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: c } = await query<{ n: string }>(
    `SELECT count(*) AS n FROM users u ${clause}`,
    values,
  );
  const { rows } = await query(
    `${USER_SELECT} ${clause} ORDER BY u.created_at DESC LIMIT ${f.pageSize} OFFSET ${offsetOf(f)}`,
    values,
  );
  return { data: rows, meta: pageMeta(f, Number(c[0]?.n ?? 0)) };
}

export async function getUser(id: string) {
  const { rows } = await query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  if (!rows[0]) throw AppError.notFound('ไม่พบผู้ใช้');
  return rows[0];
}

/** ช่างทั้งหมดที่ใช้งานอยู่ + จำนวนงานค้าง (ใช้ตอนมอบหมายงาน) */
export async function listTechnicians() {
  const { rows } = await query(
    `SELECT u.id, u.full_name AS "fullName", u.email,
            count(t.id) FILTER (WHERE t.status IN ${ACTIVE_STATUSES}) ::int AS "activeTickets"
     FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id
     WHERE u.role = 'technician' AND u.is_active
     GROUP BY u.id ORDER BY "activeTickets", u.full_name`,
  );
  return rows;
}

async function activeTicketCount(userId: string): Promise<number> {
  const { rows } = await query<{ n: string }>(
    `SELECT count(*) AS n FROM tickets WHERE assignee_id = $1 AND status IN ${ACTIVE_STATUSES}`,
    [userId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** ต้องเหลือ Admin ที่ใช้งานอยู่อย่างน้อย 1 คนเสมอ */
async function assertAnotherActiveAdminExists(excludeId: string) {
  const { rows } = await query<{ n: string }>(
    "SELECT count(*) AS n FROM users WHERE role = 'admin' AND is_active AND id <> $1",
    [excludeId],
  );
  if (Number(rows[0]?.n) < 1) throw AppError.conflict('ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน');
}

async function loadTarget(id: string) {
  const { rows } = await query<{ id: string; role: Role; is_active: boolean }>(
    'SELECT id, role, is_active FROM users WHERE id = $1',
    [id],
  );
  if (!rows[0]) throw AppError.notFound('ไม่พบผู้ใช้');
  return rows[0];
}

export async function setRole(actorId: string, targetId: string, role: Role) {
  if (actorId === targetId) throw AppError.conflict('ไม่สามารถเปลี่ยน role ของตัวเองได้');
  const target = await loadTarget(targetId);
  if (target.role === role) return getUser(targetId);

  if (target.role === 'technician' && (await activeTicketCount(targetId)) > 0) {
    throw AppError.conflict('ช่างคนนี้ยังมีงานค้างอยู่ ต้องย้ายงานให้คนอื่นก่อน');
  }
  if (target.role === 'admin') await assertAnotherActiveAdminExists(targetId);

  await query('UPDATE users SET role = $1 WHERE id = $2', [role, targetId]);
  return getUser(targetId);
}

export async function setStatus(actorId: string, targetId: string, isActive: boolean) {
  if (actorId === targetId) throw AppError.conflict('ไม่สามารถปิดการใช้งานตัวเองได้');
  const target = await loadTarget(targetId);

  if (!isActive) {
    if (target.role === 'technician' && (await activeTicketCount(targetId)) > 0) {
      throw AppError.conflict('ช่างคนนี้ยังมีงานค้างอยู่ ต้องย้ายงานให้คนอื่นก่อน');
    }
    if (target.role === 'admin') await assertAnotherActiveAdminExists(targetId);
  }

  await withTransaction(async (client) => {
    await client.query('UPDATE users SET is_active = $1 WHERE id = $2', [isActive, targetId]);
    // ปิดการใช้งาน → ยกเลิก session ทั้งหมดของคนนั้นทันที
    if (!isActive) {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [targetId],
      );
    }
  });
  return getUser(targetId);
}

/** ออกรหัสผ่านชั่วคราว (แสดงให้ Admin เห็นครั้งเดียว) และบังคับให้เปลี่ยนตอนล็อกอินครั้งต่อไป */
export async function resetPassword(targetId: string) {
  await loadTarget(targetId);
  const temporaryPassword = generateTemporaryPassword();
  await withTransaction(async (client) => {
    await client.query(
      'UPDATE users SET password_hash = $1, must_change_password = true WHERE id = $2',
      [await hashPassword(temporaryPassword), targetId],
    );
    await client.query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [targetId],
    );
  });
  return { temporaryPassword };
}
