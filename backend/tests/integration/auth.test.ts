import request from 'supertest';
import app from '../../src/app.js';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { query } from '../../src/db/pool.js';
import { TEST_PASSWORD, closePool, createUser, resetDb } from '../helpers/db.js';
import { api, bearer, login } from '../helpers/http.js';

beforeEach(resetDb);
afterAll(closePool);

describe('POST /auth/register', () => {
  const valid = { email: 'New.User@Test.local', password: 'Abcdef12', fullName: 'New User' };

  it('สมัครสำเร็จ → role เป็น user เสมอ แม้ส่ง role มา และอีเมลถูกแปลงเป็นตัวพิมพ์เล็ก', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'new.user@test.local', role: 'user' });
    expect(res.body).not.toHaveProperty('password_hash');
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('อีเมลซ้ำ (ไม่สนตัวพิมพ์ใหญ่เล็ก) → 409', async () => {
    await api().post('/api/v1/auth/register').send(valid).expect(201);
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, email: 'new.user@test.local' });
    expect(res.status).toBe(409);
  });

  it('รหัสผ่านไม่ผ่านนโยบาย → 422 พร้อมบอกฟิลด์', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('password');
  });
});

describe('POST /auth/login', () => {
  it('สำเร็จ → ได้ access token + refresh cookie แบบ httpOnly', async () => {
    const u = await createUser('user');
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: u.email, role: 'user' });
    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookie).toContain('refresh_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Path=/api/v1/auth');
  });

  it('รหัสผิด และอีเมลไม่มีในระบบ → 401 ข้อความเดียวกัน', async () => {
    const u = await createUser('user');
    const wrong = await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'Wrong123' });
    const none = await api()
      .post('/api/v1/auth/login')
      .send({ email: 'x@test.local', password: 'Wrong123' });
    expect(wrong.status).toBe(401);
    expect(none.status).toBe(401);
    expect(wrong.body.detail).toBe(none.body.detail);
  });

  it('บัญชีที่ถูกปิดการใช้งานล็อกอินไม่ได้ → 403', async () => {
    const u = await createUser('user', { isActive: false });
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password });
    expect(res.status).toBe(403);
  });

  it('ล็อกอินผิดครบ 5 ครั้ง → ครั้งที่ 6 โดนบล็อก 429 (แม้ใส่รหัสถูก)', async () => {
    const u = await createUser('user');
    for (let i = 0; i < 5; i++) {
      await api()
        .post('/api/v1/auth/login')
        .send({ email: u.email, password: 'Wrong123' })
        .expect(401);
    }
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password });
    expect(res.status).toBe(429);
  });
});

describe('GET /auth/me และ middleware authenticate', () => {
  it('ไม่มี token → 401, token มั่ว → 401', async () => {
    await api().get('/api/v1/auth/me').expect(401);
    await api().get('/api/v1/auth/me').set(bearer('not-a-jwt')).expect(401);
  });

  it('มี token → ได้ข้อมูลตัวเอง', async () => {
    const u = await createUser('technician');
    const { token } = await login(u.email);
    const res = await api().get('/api/v1/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('technician');
  });

  it('ถูก deactivate หลังล็อกอิน → token เดิมใช้ไม่ได้ทันที', async () => {
    const u = await createUser('user');
    const { token } = await login(u.email);
    await query('UPDATE users SET is_active = false WHERE id = $1', [u.id]);
    await api().get('/api/v1/auth/me').set(bearer(token)).expect(401);
  });

  it('PATCH /auth/me แก้ชื่อและเบอร์โทร', async () => {
    const u = await createUser('user');
    const { token } = await login(u.email);
    const res = await api()
      .patch('/api/v1/auth/me')
      .set(bearer(token))
      .send({ fullName: 'ชื่อใหม่', phone: '081-234-5678' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ fullName: 'ชื่อใหม่', phone: '081-234-5678' });
  });
});

describe('refresh token rotation', () => {
  it('refresh สำเร็จ → ได้ token ใหม่ และ cookie ใหม่ ใบเก่าใช้ซ้ำไม่ได้ + ใบใหม่ถูกยกเลิกด้วย (จับการขโมย)', async () => {
    const u = await createUser('user');
    const { cookies } = await login(u.email);

    const first = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(first.status).toBe(200);
    expect(first.body.accessToken).toEqual(expect.any(String));
    const newCookies = first.headers['set-cookie'] as unknown as string[];

    // ใช้ token ใบเก่าซ้ำ → 401 และยกเลิกทุกใบของผู้ใช้
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(reuse.status).toBe(401);
    const afterReuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookies);
    expect(afterReuse.status).toBe(401);
  });

  it('ไม่มี cookie → 401', async () => {
    await api().post('/api/v1/auth/refresh').expect(401);
  });

  it('logout แล้ว refresh ไม่ได้', async () => {
    const u = await createUser('user');
    const { cookies } = await login(u.email);
    await request(app).post('/api/v1/auth/logout').set('Cookie', cookies).expect(204);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies).expect(401);
  });
});

describe('change password', () => {
  it('เปลี่ยนสำเร็จ → รหัสเก่าล็อกอินไม่ได้ รหัสใหม่ได้ และ session เก่าถูกยกเลิก', async () => {
    const u = await createUser('user');
    const { token, cookies } = await login(u.email);
    const res = await api()
      .post('/api/v1/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'NewPass123' });
    expect(res.status).toBe(200);

    await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: TEST_PASSWORD })
      .expect(401);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'NewPass123' })
      .expect(200);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies).expect(401);
  });

  it('รหัสปัจจุบันผิด → 422', async () => {
    const u = await createUser('user');
    const { token } = await login(u.email);
    const res = await api()
      .post('/api/v1/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: 'Wrong1234', newPassword: 'NewPass123' });
    expect(res.status).toBe(422);
  });

  it('ถูกบังคับเปลี่ยนรหัส: เข้า /auth/me ได้ แต่ endpoint อื่นถูกบล็อก 403', async () => {
    const u = await createUser('user', { mustChangePassword: true });
    const { token } = await login(u.email);
    await api().get('/api/v1/auth/me').set(bearer(token)).expect(200);
    const blocked = await api().get('/api/v1/tickets').set(bearer(token));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('password_change_required');
  });
});
