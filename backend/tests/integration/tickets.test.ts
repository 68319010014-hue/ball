import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { query } from '../../src/db/pool.js';
import { closePool, resetDb } from '../helpers/db.js';
import { api, bearer } from '../helpers/http.js';
import { act, createTicket, setupWorld, type World } from '../helpers/tickets.js';

let w: World;
beforeEach(async () => {
  await resetDb();
  w = await setupWorld();
});
afterAll(closePool);

describe('สร้าง ticket', () => {
  it('คำนวณ priority (Impact medium × Urgency high = P2), ออกเลข TKT-ปี-0001, ตั้ง SLA และ audit log', async () => {
    const t = await createTicket(w);
    expect(t.priority).toBe('p2');
    expect(t.status).toBe('open');
    expect(t.ticketNo).toMatch(/^TKT-\d{4}-0001$/);

    const second = await createTicket(w);
    expect(second.ticketNo).toMatch(/^TKT-\d{4}-0002$/);

    const detail = await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.user));
    expect(new Date(detail.body.responseDueAt).getTime()).toBeLessThan(
      new Date(detail.body.resolutionDueAt).getTime(),
    );
    expect(detail.body.allowedActions).toEqual(['cancel']);

    const events = await api().get(`/api/v1/tickets/${t.id}/events`).set(bearer(w.tokens.user));
    expect(events.body.map((e: { eventType: string }) => e.eventType)).toEqual(['created']);
  });

  it('เฉพาะ User สร้างได้ (ช่าง/Admin → 403) และข้อมูลไม่ครบ → 422', async () => {
    const body = {
      title: 'หัวข้อทดสอบ',
      description: 'รายละเอียดทดสอบ',
      categoryId: w.categoryId,
      locationId: w.locationId,
      impact: 'low',
      urgency: 'low',
    };
    await api().post('/api/v1/tickets').set(bearer(w.tokens.tech)).send(body).expect(403);
    await api().post('/api/v1/tickets').set(bearer(w.tokens.admin)).send(body).expect(403);
    const bad = await api().post('/api/v1/tickets').set(bearer(w.tokens.user)).send({ title: 'x' });
    expect(bad.status).toBe(422);
  });

  it('สร้างพร้อมกัน 8 ใบ เลขไม่ซ้ำ', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => createTicket(w)));
    expect(new Set(results.map((r) => r.ticketNo)).size).toBe(8);
  });

  it('สถานที่ที่ไม่มีอยู่ → 422', async () => {
    const res = await api().post('/api/v1/tickets').set(bearer(w.tokens.user)).send({
      title: 'ทดสอบ',
      description: 'ทดสอบ ทดสอบ',
      categoryId: w.categoryId,
      locationId: 99999,
      impact: 'low',
      urgency: 'low',
    });
    expect(res.status).toBe(422);
  });
});

describe('สิทธิ์การมองเห็น', () => {
  it('User เห็นเฉพาะของตัวเอง (ของคนอื่น → 404), ช่างเห็นคิว open แต่ไม่เห็นงานของช่างคนอื่น', async () => {
    const t = await createTicket(w);
    await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.otherUser)).expect(404);
    await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.otherTech)).expect(200); // คิว open

    await act(w.tokens.tech, t.id, 'claim').expect(200);
    await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.otherTech)).expect(404);
    await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.admin)).expect(200);
  });

  it('รายการ: User เห็นของตัวเอง, ช่างแยก queue/mine, Admin เห็นทั้งหมด', async () => {
    const a = await createTicket(w);
    await createTicket(w);
    await act(w.tokens.tech, a.id, 'claim').expect(200);

    const list = (token: string, qs = '') => api().get(`/api/v1/tickets${qs}`).set(bearer(token));
    expect((await list(w.tokens.user)).body.meta.total).toBe(2);
    expect((await list(w.tokens.otherUser)).body.meta.total).toBe(0);
    expect((await list(w.tokens.tech, '?view=queue')).body.meta.total).toBe(1);
    expect((await list(w.tokens.tech, '?view=mine')).body.meta.total).toBe(1);
    expect((await list(w.tokens.admin)).body.meta.total).toBe(2);
  });

  it('ค้นหา กรอง เรียง แบ่งหน้า', async () => {
    await createTicket(w, { title: 'เครื่องพิมพ์กระดาษติด', impact: 'low', urgency: 'low' });
    await createTicket(w, { title: 'อินเทอร์เน็ตใช้ไม่ได้', impact: 'high', urgency: 'high' });
    await createTicket(w, { title: 'โปรเจคเตอร์ภาพเบลอ' });

    const get = (qs: string) => api().get(`/api/v1/tickets${qs}`).set(bearer(w.tokens.admin));
    expect((await get('?q=เครื่องพิมพ์')).body.meta.total).toBe(1);
    expect((await get('?priority=p1')).body.data[0].title).toBe('อินเทอร์เน็ตใช้ไม่ได้');
    const sorted = await get('?sort=priority&order=asc');
    expect(sorted.body.data.map((r: { priority: string }) => r.priority)).toEqual([
      'p1',
      'p2',
      'p4',
    ]);
    const page = await get('?pageSize=2&page=2');
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
    expect((await get('?status=closed,cancelled')).body.meta.total).toBe(0);
  });
});

describe('วงจรงานตั้งแต่แจ้งจนปิด + audit log', () => {
  it('open → assigned → in_progress → on_hold → in_progress → resolved → reopen → resolved → closed (CSAT)', async () => {
    const t = await createTicket(w);
    const { tech, user, admin } = w.tokens;

    expect((await act(tech, t.id, 'claim')).body.status).toBe('assigned');
    expect((await act(tech, t.id, 'start')).body.status).toBe('in_progress');
    const held = await act(tech, t.id, 'hold', { reason: 'waiting_parts', note: 'สั่งอะไหล่' });
    expect(held.body).toMatchObject({ status: 'on_hold', holdReason: 'waiting_parts' });
    expect(held.body.sla.resolution).toBe('paused');
    expect((await act(tech, t.id, 'resume')).body).toMatchObject({
      status: 'in_progress',
      holdReason: null,
    });

    const resolved = await act(tech, t.id, 'resolve', { resolutionNote: 'เปลี่ยน power supply' });
    expect(resolved.body).toMatchObject({
      status: 'resolved',
      resolutionNote: 'เปลี่ยน power supply',
    });

    const reopened = await act(user, t.id, 'reopen', { reason: 'ยังเปิดไม่ติดเหมือนเดิม' });
    expect(reopened.body).toMatchObject({
      status: 'in_progress',
      reopenCount: 1,
      assigneeId: w.users.tech.id,
    });

    await act(tech, t.id, 'resolve', { resolutionNote: 'เปลี่ยนเมนบอร์ด' }).expect(200);
    const closed = await act(user, t.id, 'close', { csatScore: 5, csatComment: 'ดีมาก' });
    expect(closed.body).toMatchObject({ status: 'closed', csatScore: 5 });
    expect(closed.body.allowedActions).toEqual([]);

    // สถานะสุดท้ายแก้ต่อไม่ได้ แม้เป็น Admin
    await act(admin, t.id, 'cancel', { reason: 'ทดสอบยกเลิก' }).expect(409);

    const events = await api().get(`/api/v1/tickets/${t.id}/events`).set(bearer(user));
    const trail = events.body.map((e: { eventType: string; fromValue: string; toValue: string }) =>
      e.eventType === 'status_changed' ? `${e.fromValue}>${e.toValue}` : e.eventType,
    );
    expect(trail).toEqual([
      'created',
      'open>assigned',
      'assigned',
      'assigned>in_progress',
      'in_progress>on_hold',
      'on_hold>in_progress',
      'in_progress>resolved',
      'resolved>in_progress',
      'in_progress>resolved',
      'resolved>closed',
    ]);
  });

  it('ข้ามขั้นไม่ได้ (409) และเงื่อนไขข้อมูล: hold ต้องมีเหตุผล, resolve ต้องมีวิธีแก้ (422)', async () => {
    const t = await createTicket(w);
    await act(w.tokens.admin, t.id, 'resolve', { resolutionNote: 'ข้ามขั้น' }).expect(409);
    await act(w.tokens.user, t.id, 'close').expect(409);
    await act(w.tokens.tech, t.id, 'claim').expect(200);
    await act(w.tokens.tech, t.id, 'start').expect(200);
    await act(w.tokens.tech, t.id, 'hold', {}).expect(422);
    await act(w.tokens.tech, t.id, 'resolve', {}).expect(422);
  });

  it('คืนงานกลับคิว (release) แล้วช่างคนอื่นรับต่อได้', async () => {
    const t = await createTicket(w);
    await act(w.tokens.tech, t.id, 'claim').expect(200);
    await act(w.tokens.otherTech, t.id, 'release').expect(404); // ไม่ใช่งานของเขา มองไม่เห็น
    const released = await act(w.tokens.tech, t.id, 'release', { reason: 'ติดงานอื่น' });
    expect(released.body).toMatchObject({ status: 'open', assigneeId: null });
    await act(w.tokens.otherTech, t.id, 'claim').expect(200);
  });

  it('ช่างสองคนกดรับพร้อมกัน ได้คนเดียว อีกคนได้ 409', async () => {
    const t = await createTicket(w);
    const [a, b] = await Promise.all([
      act(w.tokens.tech, t.id, 'claim'),
      act(w.tokens.otherTech, t.id, 'claim'),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });

  it('Admin มอบหมายและเปลี่ยนช่างได้ (สถานะคงเดิม), เลือกคนที่ไม่ใช่ช่าง → 422', async () => {
    const t = await createTicket(w);
    const { admin } = w.tokens;
    await act(admin, t.id, 'assign', { assigneeId: w.users.user.id }).expect(422);
    const assigned = await act(admin, t.id, 'assign', { assigneeId: w.users.tech.id });
    expect(assigned.body).toMatchObject({ status: 'assigned', assigneeId: w.users.tech.id });
    await act(w.tokens.tech, t.id, 'start').expect(200);
    const moved = await act(admin, t.id, 'assign', { assigneeId: w.users.otherTech.id });
    expect(moved.body).toMatchObject({ status: 'in_progress', assigneeId: w.users.otherTech.id });
  });

  it('การยกเลิก: เจ้าของยกเลิกได้ตอน open, หลังมีคนรับต้องเป็น Admin, ต้องมีเหตุผล', async () => {
    const a = await createTicket(w);
    await act(w.tokens.user, a.id, 'cancel', {}).expect(422);
    const cancelled = await act(w.tokens.user, a.id, 'cancel', { reason: 'แจ้งผิดห้อง' });
    expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelReason: 'แจ้งผิดห้อง' });

    const b = await createTicket(w);
    await act(w.tokens.tech, b.id, 'claim').expect(200);
    await act(w.tokens.user, b.id, 'cancel', { reason: 'ไม่ต้องการแล้ว' }).expect(403);
    await act(w.tokens.admin, b.id, 'cancel', { reason: 'ซ้ำกับใบอื่น' }).expect(200);

    // ยกเลิกตอน On Hold ได้ (ล้างเหตุผลพักงานตามเงื่อนไขตาราง)
    const c = await createTicket(w);
    await act(w.tokens.tech, c.id, 'claim').expect(200);
    await act(w.tokens.tech, c.id, 'start').expect(200);
    await act(w.tokens.tech, c.id, 'hold', { reason: 'waiting_vendor' }).expect(200);
    await act(w.tokens.admin, c.id, 'cancel', { reason: 'ยกเลิกสัญญา' }).expect(200);
  });

  it('CSAT: Admin ปิดงานพร้อมให้คะแนนแทนเจ้าของไม่ได้', async () => {
    const t = await createTicket(w);
    await act(w.tokens.tech, t.id, 'claim');
    await act(w.tokens.tech, t.id, 'start');
    await act(w.tokens.tech, t.id, 'resolve', { resolutionNote: 'เรียบร้อย' });
    await act(w.tokens.admin, t.id, 'close', { csatScore: 5 }).expect(422);
    await act(w.tokens.admin, t.id, 'close').expect(200);
  });
});

describe('แก้ไข ticket และ priority', () => {
  it('เจ้าของแก้ได้ตอน open และ priority คำนวณใหม่; หลังมีคนรับแก้ไม่ได้', async () => {
    const t = await createTicket(w);
    const edited = await api()
      .patch(`/api/v1/tickets/${t.id}`)
      .set(bearer(w.tokens.user))
      .send({ impact: 'high', title: 'หัวข้อใหม่' });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ priority: 'p1', title: 'หัวข้อใหม่' });

    await api()
      .patch(`/api/v1/tickets/${t.id}`)
      .set(bearer(w.tokens.otherUser))
      .send({ title: 'แอบแก้' })
      .expect(404);
    await act(w.tokens.tech, t.id, 'claim').expect(200);
    await api()
      .patch(`/api/v1/tickets/${t.id}`)
      .set(bearer(w.tokens.user))
      .send({ title: 'แก้ตอนมีคนรับแล้ว' })
      .expect(403);
  });

  it('ช่างเจ้าของงานปรับ priority พร้อมเหตุผล → due date คำนวณใหม่ + บันทึก audit', async () => {
    const t = await createTicket(w); // P2
    await act(w.tokens.tech, t.id, 'claim');
    const before = await api().get(`/api/v1/tickets/${t.id}`).set(bearer(w.tokens.tech));

    const res = await api()
      .patch(`/api/v1/tickets/${t.id}/priority`)
      .set(bearer(w.tokens.tech))
      .send({ priority: 'p4', reason: 'ไม่กระทบงานจริง' });
    expect(res.status).toBe(200);
    expect(res.body.priority).toBe('p4');
    expect(new Date(res.body.resolutionDueAt).getTime()).toBeGreaterThan(
      new Date(before.body.resolutionDueAt).getTime(),
    );

    const events = await api().get(`/api/v1/tickets/${t.id}/events`).set(bearer(w.tokens.tech));
    expect(events.body.at(-1)).toMatchObject({
      eventType: 'priority_changed',
      fromValue: 'p2',
      toValue: 'p4',
      note: 'ไม่กระทบงานจริง',
    });

    await api()
      .patch(`/api/v1/tickets/${t.id}/priority`)
      .set(bearer(w.tokens.tech))
      .send({ priority: 'p4', reason: 'ซ้ำ' })
      .expect(409);
    await api()
      .patch(`/api/v1/tickets/${t.id}/priority`)
      .set(bearer(w.tokens.user))
      .send({ priority: 'p1', reason: 'เร่งด่วน' })
      .expect(403);
  });
});

describe('SLA', () => {
  it('On Hold หยุดนาฬิกา → resume ขยาย due date ตามเวลาทำการที่หยุดไป', async () => {
    const t = await createTicket(w);
    await act(w.tokens.tech, t.id, 'claim');
    await act(w.tokens.tech, t.id, 'start');
    await act(w.tokens.tech, t.id, 'hold', { reason: 'waiting_parts' });
    // ย้อนเวลาเริ่มพักงานไป 2 วันทำการ เพื่อจำลองว่าพักมานานแล้ว
    const { rows } = await query<{ resolution_due_at: Date }>(
      'SELECT resolution_due_at FROM tickets WHERE id = $1',
      [t.id],
    );
    const dueBefore = rows[0]!.resolution_due_at;
    await query("UPDATE tickets SET sla_paused_at = now() - interval '7 days' WHERE id = $1", [
      t.id,
    ]);

    const resumed = await act(w.tokens.tech, t.id, 'resume');
    expect(resumed.status).toBe(200);
    expect(new Date(resumed.body.resolutionDueAt).getTime()).toBeGreaterThan(dueBefore.getTime());
    expect(resumed.body.slaPausedAt).toBeNull();
  });

  it('กรอง overdue: งานที่เลยกำหนดและยังไม่หยุดนับ', async () => {
    const late = await createTicket(w);
    await createTicket(w);
    await query(
      "UPDATE tickets SET response_due_at = now() - interval '1 day', resolution_due_at = now() - interval '1 hour' WHERE id = $1",
      [late.id],
    );
    const res = await api().get('/api/v1/tickets?overdue=true').set(bearer(w.tokens.admin));
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].id).toBe(late.id);
    expect(res.body.data[0].sla.response).toBe('breached');
  });
});

describe('คอมเมนต์และหมายเหตุภายใน', () => {
  it('User ไม่เห็นหมายเหตุภายใน, เขียน internal ไม่ได้, ช่างเขียนได้, คนนอกเขียนไม่ได้', async () => {
    const t = await createTicket(w);
    const post = (token: string, body: object) =>
      api().post(`/api/v1/tickets/${t.id}/comments`).set(bearer(token)).send(body);

    await post(w.tokens.tech, { body: 'ช่างในคิวดูได้อย่างเดียว' }).expect(403); // ยังไม่ใช่งานของเขา
    await act(w.tokens.tech, t.id, 'claim');
    await post(w.tokens.user, { body: 'ช่วยด้วยครับ' }).expect(201);
    await post(w.tokens.user, { body: 'แอบเขียน internal', visibility: 'internal' }).expect(403);
    await post(w.tokens.tech, { body: 'ตรวจพบว่าแหล่งจ่ายไฟเสีย', visibility: 'internal' }).expect(201);
    await post(w.tokens.tech, { body: 'กำลังดำเนินการ' }).expect(201);
    await post(w.tokens.otherUser, { body: 'คนอื่น' }).expect(404);

    const asUser = await api().get(`/api/v1/tickets/${t.id}/comments`).set(bearer(w.tokens.user));
    expect(asUser.body.map((c: { visibility: string }) => c.visibility)).toEqual([
      'public',
      'public',
    ]);
    const asTech = await api().get(`/api/v1/tickets/${t.id}/comments`).set(bearer(w.tokens.tech));
    expect(asTech.body).toHaveLength(3);
  });

  it('ปิดรับคอมเมนต์เมื่องาน Closed/Cancelled', async () => {
    const t = await createTicket(w);
    await act(w.tokens.user, t.id, 'cancel', { reason: 'แจ้งผิด' });
    await api()
      .post(`/api/v1/tickets/${t.id}/comments`)
      .set(bearer(w.tokens.user))
      .send({ body: 'ขอโทษครับ' })
      .expect(403);
  });
});
