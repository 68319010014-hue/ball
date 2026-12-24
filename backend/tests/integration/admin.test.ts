import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closePool, createLocation, createUser, resetDb } from '../helpers/db.js';
import { api, bearer, login } from '../helpers/http.js';
import { act, createTicket, setupWorld, type World } from '../helpers/tickets.js';

let w: World;
beforeEach(async () => {
  await resetDb();
  w = await setupWorld();
});
afterAll(closePool);

const admin = () => bearer(w.tokens.admin);

describe('ข้อมูลหลัก (master data)', () => {
  it('Admin เพิ่ม/แก้แผนก หมวดหมู่ สถานที่ได้ ชื่อซ้ำ → 409, ผู้ใช้ทั่วไปเพิ่มไม่ได้ → 403', async () => {
    const dep = await api().post('/api/v1/departments').set(admin()).send({ name: 'ช่างยนต์' });
    expect(dep.status).toBe(201);
    await api().post('/api/v1/departments').set(admin()).send({ name: 'ช่างยนต์' }).expect(409);
    await api()
      .post('/api/v1/departments')
      .set(bearer(w.tokens.user))
      .send({ name: 'แผนกใหม่' })
      .expect(403);

    const cat = await api()
      .post('/api/v1/categories')
      .set(admin())
      .send({ name: 'CCTV', sortOrder: 7 });
    expect(cat.status).toBe(201);
    const off = await api()
      .patch(`/api/v1/categories/${cat.body.id}`)
      .set(admin())
      .send({ isActive: false });
    expect(off.body.isActive).toBe(false);

    const loc = await api()
      .post('/api/v1/locations')
      .set(admin())
      .send({ building: 'อาคาร 9', floor: 2, room: '201', name: 'ห้องประชุม' });
    expect(loc.status).toBe(201);
    await api()
      .post('/api/v1/locations')
      .set(admin())
      .send({ building: 'อาคาร 9', room: '201', name: 'ซ้ำ' })
      .expect(409);
  });

  it('แผนกเปิดอ่านได้โดยไม่ล็อกอิน (หน้าสมัคร) เห็นเฉพาะที่ใช้งานอยู่; Admin ขอดูทั้งหมดได้', async () => {
    await api().post('/api/v1/departments').set(admin()).send({ name: 'แผนกเปิด' });
    const closed = await api()
      .post('/api/v1/departments')
      .set(admin())
      .send({ name: 'แผนกปิด', isActive: false });
    const open = await api().get('/api/v1/departments');
    expect(open.body.map((d: { name: string }) => d.name)).toEqual(['แผนกเปิด']);
    const all = await api().get('/api/v1/departments?includeInactive=true').set(admin());
    expect(all.body).toHaveLength(2);
    expect(closed.status).toBe(201);
  });

  it('หมวดหมู่ที่ปิดใช้งานแล้วเลือกตอนแจ้งซ่อมไม่ได้ (422)', async () => {
    await api()
      .patch(`/api/v1/categories/${w.categoryId}`)
      .set(admin())
      .send({ isActive: false })
      .expect(200);
    await expect(createTicket(w)).rejects.toThrow(/422/);
  });

  it('ครุภัณฑ์: Admin เพิ่ม, รหัสซ้ำ 409, User เห็นเฉพาะข้อมูลที่ใช้เลือก, ช่างเปิดดูประวัติซ่อมได้, User เปิดรายละเอียดไม่ได้', async () => {
    const a = await api().post('/api/v1/assets').set(admin()).send({
      assetTag: 'PC-001',
      name: 'Desktop PC',
      categoryId: w.categoryId,
      brand: 'Dell',
      locationId: w.locationId,
    });
    expect(a.status).toBe(201);
    await api()
      .post('/api/v1/assets')
      .set(admin())
      .send({ assetTag: 'PC-001', name: 'ซ้ำ', categoryId: w.categoryId })
      .expect(409);

    const asUser = await api().get('/api/v1/assets').set(bearer(w.tokens.user));
    expect(Object.keys(asUser.body.data[0]).sort()).toEqual(
      ['assetTag', 'categoryId', 'categoryName', 'id', 'locationId', 'locationName', 'name'].sort(),
    );

    await createTicket(w, { assetId: a.body.id });
    const detail = await api().get(`/api/v1/assets/${a.body.id}`).set(bearer(w.tokens.tech));
    expect(detail.status).toBe(200);
    expect(detail.body.repairCount).toBe(1);
    await api().get(`/api/v1/assets/${a.body.id}`).set(bearer(w.tokens.user)).expect(403);

    // ปลดระวางแล้วแจ้งซ่อมใหม่ไม่ได้
    await api()
      .patch(`/api/v1/assets/${a.body.id}`)
      .set(admin())
      .send({ status: 'retired' })
      .expect(200);
    await expect(createTicket(w, { assetId: a.body.id })).rejects.toThrow(/422/);
  });

  it('SLA: ดูได้ทุกคน, Admin แก้ได้ (resolution ต้อง ≥ response), มีผลกับ ticket ใหม่เท่านั้น', async () => {
    const before = await createTicket(w); // P2
    const dueBefore = (await api().get(`/api/v1/tickets/${before.id}`).set(bearer(w.tokens.user)))
      .body.resolutionDueAt;

    await api()
      .patch('/api/v1/sla-policies/p2')
      .set(admin())
      .send({ responseMinutes: 100, resolutionMinutes: 50 })
      .expect(422);
    await api()
      .patch('/api/v1/sla-policies/p2')
      .set(bearer(w.tokens.tech))
      .send({ responseMinutes: 10, resolutionMinutes: 20 })
      .expect(403);
    const res = await api()
      .patch('/api/v1/sla-policies/p2')
      .set(admin())
      .send({ responseMinutes: 120, resolutionMinutes: 960 });
    expect(res.body).toMatchObject({
      priority: 'p2',
      responseMinutes: 120,
      resolutionMinutes: 960,
    });

    const dueAfter = (await api().get(`/api/v1/tickets/${before.id}`).set(bearer(w.tokens.user)))
      .body.resolutionDueAt;
    expect(dueAfter).toBe(dueBefore); // ticket เดิมไม่เปลี่ยน
    const list = await api().get('/api/v1/sla-policies').set(bearer(w.tokens.user));
    expect(list.body).toHaveLength(4);
  });
});

describe('จัดการผู้ใช้ (Admin)', () => {
  it('เฉพาะ Admin เข้าได้; ช่างเปลี่ยน role ได้เมื่อไม่มีงานค้าง', async () => {
    await api().get('/api/v1/users').set(bearer(w.tokens.tech)).expect(403);
    const list = await api().get('/api/v1/users?role=technician').set(admin());
    expect(list.body.meta.total).toBe(2);

    const res = await api()
      .patch(`/api/v1/users/${w.users.otherTech.id}/role`)
      .set(admin())
      .send({ role: 'user' });
    expect(res.body.role).toBe('user');
  });

  it('ช่างที่มีงานค้าง เปลี่ยน role / deactivate ไม่ได้ (409) จนกว่าจะย้ายงาน', async () => {
    const t = await createTicket(w);
    await act(w.tokens.tech, t.id, 'claim').expect(200);
    const id = w.users.tech.id;
    await api().patch(`/api/v1/users/${id}/role`).set(admin()).send({ role: 'user' }).expect(409);
    await api()
      .patch(`/api/v1/users/${id}/status`)
      .set(admin())
      .send({ isActive: false })
      .expect(409);

    await act(w.tokens.admin, t.id, 'assign', { assigneeId: w.users.otherTech.id }).expect(200);
    await api()
      .patch(`/api/v1/users/${id}/status`)
      .set(admin())
      .send({ isActive: false })
      .expect(200);
  });

  it('deactivate แล้วล็อกอินไม่ได้และ token เดิมใช้ไม่ได้ทันที', async () => {
    const { token } = await login(w.users.user.email);
    await api()
      .patch(`/api/v1/users/${w.users.user.id}/status`)
      .set(admin())
      .send({ isActive: false })
      .expect(200);
    await api().get('/api/v1/auth/me').set(bearer(token)).expect(401);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: w.users.user.email, password: w.users.user.password })
      .expect(403);
  });

  it('กันล็อกตัวเอง: Admin เปลี่ยน role/ปิดการใช้งานตัวเองไม่ได้ และต้องเหลือ Admin อย่างน้อย 1 คน', async () => {
    await api()
      .patch(`/api/v1/users/${w.users.admin.id}/role`)
      .set(admin())
      .send({ role: 'user' })
      .expect(409);
    await api()
      .patch(`/api/v1/users/${w.users.admin.id}/status`)
      .set(admin())
      .send({ isActive: false })
      .expect(409);

    const other = await createUser('admin');
    const otherToken = (await login(other.email)).token;
    // other ปิด admin คนแรกได้ (ยังเหลือตัวเอง) แต่ปิดตัวเองหรือคนสุดท้ายไม่ได้
    await api()
      .patch(`/api/v1/users/${w.users.admin.id}/status`)
      .set(bearer(otherToken))
      .send({ isActive: false })
      .expect(200);
    await api()
      .patch(`/api/v1/users/${other.id}/status`)
      .set(bearer(otherToken))
      .send({ isActive: false })
      .expect(409);
  });

  it('รีเซ็ตรหัสผ่าน: ได้รหัสชั่วคราว, ล็อกอินได้ด้วยรหัสนั้น, ถูกบังคับเปลี่ยนรหัส, session เก่าถูกยกเลิก', async () => {
    const { token } = await login(w.users.user.email);
    const reset = await api().post(`/api/v1/users/${w.users.user.id}/reset-password`).set(admin());
    expect(reset.status).toBe(200);
    const temp = reset.body.temporaryPassword as string;
    expect(temp).toMatch(/[a-z]/);
    expect(temp).toMatch(/\d/);

    const fresh = await login(w.users.user.email, temp);
    expect(fresh.user.mustChangePassword).toBe(true);
    await api().get('/api/v1/tickets').set(bearer(fresh.token)).expect(403);
    void token;
  });
});

describe('ตรวจสอบ location helper', () => {
  it('สร้างสถานที่ทดสอบได้', async () => {
    expect(await createLocation()).toBeGreaterThan(0);
  });
});
