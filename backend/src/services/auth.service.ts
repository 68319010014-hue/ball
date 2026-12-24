import { query, withTransaction } from '../db/pool.js';
import type { Role } from '../domain/types.js';
import { AppError } from '../lib/errors.js';
import { ACCESS_TOKEN_TTL_SECONDS, signAccessToken } from '../lib/jwt.js';
import { isForeignKeyViolation, isUniqueViolation } from '../lib/pg-errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { REFRESH_TOKEN_TTL_MS, generateRefreshToken, hashToken } from '../lib/refresh-token.js';
import type { RegisterBody, UpdateMeBody } from '../schemas/auth.js';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  departmentId: number | null;
  departmentName: string | null;
  role: Role;
  mustChangePassword: boolean;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  department_id: number | null;
  department_name: string | null;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
}

const USER_SELECT = `
  SELECT u.id, u.email, u.password_hash, u.full_name, u.phone, u.department_id,
         d.name AS department_name, u.role, u.is_active, u.must_change_password
  FROM users u LEFT JOIN departments d ON d.id = u.department_id`;

export const toPublicUser = (u: UserRow): PublicUser => ({
  id: u.id,
  email: u.email,
  fullName: u.full_name,
  phone: u.phone,
  departmentId: u.department_id,
  departmentName: u.department_name,
  role: u.role,
  mustChangePassword: u.must_change_password,
});

/** ข้อความเดียวกันทุกกรณี ไม่บอกว่า "อีเมลไม่มีในระบบ" หรือ "รหัสผิด" (กันคนเดาอีเมลที่มีอยู่จริง) */
const INVALID_CREDENTIALS = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';

// ---------- Rate limit (เก็บใน DB เพราะ serverless ไม่มีหน่วยความจำร่วมกัน) ----------
const WINDOW_MINUTES = 15;
const MAX_FAILED_PER_EMAIL = 5;
const MAX_FAILED_PER_IP = 20;
const MAX_REGISTER_PER_IP_PER_HOUR = 10;
const REGISTER_MARK = '(register)';

async function assertLoginAllowed(email: string, ip: string | undefined) {
  const { rows } = await query<{ by_email: string; by_ip: string }>(
    `SELECT
       count(*) FILTER (WHERE email = $1) AS by_email,
       count(*) FILTER (WHERE ip = $2) AS by_ip
     FROM login_attempts
     WHERE succeeded = false AND email <> $3
       AND created_at > now() - make_interval(mins => $4)`,
    [email, ip ?? '', REGISTER_MARK, WINDOW_MINUTES],
  );
  const row = rows[0];
  if (Number(row?.by_email) >= MAX_FAILED_PER_EMAIL || Number(row?.by_ip) >= MAX_FAILED_PER_IP) {
    throw new AppError(
      429,
      'Too Many Requests',
      `ล็อกอินผิดหลายครั้งเกินไป กรุณาลองใหม่ใน ${WINDOW_MINUTES} นาที`,
    );
  }
}

const recordAttempt = (email: string, ip: string | undefined, succeeded: boolean) =>
  query('INSERT INTO login_attempts (email, ip, succeeded) VALUES ($1, $2, $3)', [
    email,
    ip ?? null,
    succeeded,
  ]);

// ---------- Token ----------
async function issueTokens(userId: string, familyId?: string) {
  const refreshToken = generateRefreshToken();
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, COALESCE($3::uuid, gen_random_uuid()), $4)`,
    [
      userId,
      hashToken(refreshToken),
      familyId ?? null,
      new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    ],
  );
  return {
    accessToken: await signAccessToken(userId),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
  };
}

async function getUserRow(id: string): Promise<UserRow> {
  const { rows } = await query<UserRow>(`${USER_SELECT} WHERE u.id = $1`, [id]);
  const user = rows[0];
  if (!user) throw AppError.notFound('ไม่พบผู้ใช้');
  return user;
}

// ---------- Use cases ----------
export async function register(body: RegisterBody, ip: string | undefined) {
  const { rows } = await query<{ n: string }>(
    `SELECT count(*) AS n FROM login_attempts
     WHERE email = $1 AND ip = $2 AND created_at > now() - interval '1 hour'`,
    [REGISTER_MARK, ip ?? ''],
  );
  if (Number(rows[0]?.n) >= MAX_REGISTER_PER_IP_PER_HOUR) {
    throw new AppError(429, 'Too Many Requests', 'สมัครสมาชิกบ่อยเกินไป กรุณาลองใหม่ภายหลัง');
  }
  await recordAttempt(REGISTER_MARK, ip, true);

  try {
    // สมัครเองได้ role 'user' เสมอ — ไม่รับ role จาก request เด็ดขาด
    const { rows: created } = await query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, phone, department_id, role)
       VALUES ($1, $2, $3, $4, $5, 'user') RETURNING id`,
      [
        body.email,
        await hashPassword(body.password),
        body.fullName,
        body.phone ?? null,
        body.departmentId ?? null,
      ],
    );
    return toPublicUser(await getUserRow(created[0]!.id));
  } catch (err) {
    if (isUniqueViolation(err)) throw AppError.conflict('อีเมลนี้ถูกใช้งานแล้ว');
    if (isForeignKeyViolation(err)) throw AppError.unprocessable('ไม่พบแผนกที่เลือก');
    throw err;
  }
}

export async function login(email: string, password: string, ip: string | undefined) {
  await assertLoginAllowed(email, ip);

  const { rows } = await query<UserRow>(`${USER_SELECT} WHERE u.email = $1`, [email]);
  const user = rows[0];
  // ตรวจรหัสผ่านเสมอแม้ไม่พบผู้ใช้ (ใช้ hash หลอก) เพื่อให้เวลาตอบใกล้เคียงกัน
  const ok = await verifyPassword(
    password,
    user?.password_hash ?? '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidi',
  );
  if (!user || !ok) {
    await recordAttempt(email, ip, false);
    throw AppError.unauthorized(INVALID_CREDENTIALS);
  }
  if (!user.is_active) {
    await recordAttempt(email, ip, false);
    throw AppError.forbidden('บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
  }

  await recordAttempt(email, ip, true);
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  const tokens = await issueTokens(user.id);
  return { ...tokens, user: toPublicUser(user) };
}

interface RefreshRow {
  id: string;
  user_id: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
}

/**
 * ต่ออายุ: ใช้ refresh token เดิม แลกของใหม่ (rotation) — token เดิมใช้ซ้ำไม่ได้อีก
 * ถ้ามีคนเอา token ที่ถูกใช้ไปแล้วมาใช้ซ้ำ = อาจถูกขโมย → ยกเลิก token ทุกใบของผู้ใช้นั้น
 */
export async function refresh(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);
  const { rows } = await query<RefreshRow>(
    'SELECT id, user_id, family_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash],
  );
  const row = rows[0];
  if (!row) throw AppError.unauthorized('Session ไม่ถูกต้อง');

  if (row.revoked_at) {
    await query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [row.user_id],
    );
    throw AppError.unauthorized('Session ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่');
  }
  if (row.expires_at.getTime() < Date.now()) throw AppError.unauthorized('Session หมดอายุ');

  const user = await getUserRow(row.user_id);
  if (!user.is_active) throw AppError.unauthorized('บัญชีนี้ใช้งานไม่ได้');

  return withTransaction(async (client) => {
    // เพิกถอนใบเดิมแบบ atomic: ถ้าสองคำขอมาพร้อมกัน มีแค่ใบเดียวที่ได้ผลลัพธ์ 1 แถว
    const revoked = await client.query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING id',
      [row.id],
    );
    if (revoked.rowCount === 0) throw AppError.unauthorized('Session ไม่ถูกต้อง');

    const next = generateRefreshToken();
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [row.user_id, hashToken(next), row.family_id, new Date(Date.now() + REFRESH_TOKEN_TTL_MS)],
    );
    await client.query('UPDATE refresh_tokens SET replaced_by_id = $1 WHERE id = $2', [
      inserted.rows[0]!.id,
      row.id,
    ]);
    return {
      accessToken: await signAccessToken(row.user_id),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: next,
      user: toPublicUser(user),
    };
  });
}

export async function logout(refreshToken: string | undefined) {
  if (!refreshToken) return;
  await query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
    [hashToken(refreshToken)],
  );
}

export async function getMe(userId: string) {
  return toPublicUser(await getUserRow(userId));
}

export async function updateMe(userId: string, body: UpdateMeBody) {
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (body.fullName !== undefined) add('full_name', body.fullName);
  if (body.phone !== undefined) add('phone', body.phone);
  if (body.departmentId !== undefined) add('department_id', body.departmentId);

  values.push(userId);
  try {
    await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
  } catch (err) {
    if (isForeignKeyViolation(err)) throw AppError.unprocessable('ไม่พบแผนกที่เลือก');
    throw err;
  }
  return getMe(userId);
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await getUserRow(userId);
  if (!(await verifyPassword(currentPassword, user.password_hash))) {
    throw AppError.unprocessable('รหัสผ่านปัจจุบันไม่ถูกต้อง');
  }
  if (currentPassword === newPassword) {
    throw AppError.unprocessable('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
  }
  await withTransaction(async (client) => {
    await client.query(
      'UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2',
      [await hashPassword(newPassword), userId],
    );
    // ยกเลิก session เดิมทุกเครื่อง
    await client.query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [userId],
    );
  });
  // ออก session ใหม่ให้เครื่องที่เปลี่ยนรหัส (ไม่ต้องล็อกอินซ้ำ)
  const tokens = await issueTokens(userId);
  return { ...tokens, user: await getMe(userId) };
}
