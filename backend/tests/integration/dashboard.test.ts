import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../../src/config/env.js';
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

async function finish(ticketId: string, csat?: number) {
  await act(w.tokens.tech, ticketId, 'claim');
  await act(w.tokens.tech, ticketId, 'start');
  await act(w.tokens.tech, ticketId, 'resolve', { resolutionNote: 'แก้แล้ว' });
  if (csat) await act(w.tokens.user, ticketId, 'close', { csatScore: csat });
}

describe('GET /dashboard/*', () => {
  it('เฉพาะ Admin (ช่าง/ผู้ใช้ → 403)', async () => {
    await api().get('/api/v1/dashboard/summary').set(bearer(w.tokens.tech)).expect(403);
    await api().get('/api/v1/dashboard/summary').set(bearer(w.tokens.user)).expect(403);
    await api().get('/api/v1/dashboard/summary').expect(401);
  });

  it('summary: นับตามสถานะ/หมวดหมู่/priority, SLA %, CSAT, เวลาเฉลี่ย และงานเกิน SLA', async () => {
    const a = await createTicket(w); // P2
    const b = await createTicket(w, { impact: 'low', urgency: 'low' }); // P4
    await createTicket(w); // ยัง open
    await finish(a.id, 4);
    await finish(b.id);
    await query(
      "UPDATE tickets SET response_due_at = now() - interval '2 days', resolution_due_at = now() - interval '1 day' WHERE ticket_no = (SELECT ticket_no FROM tickets ORDER BY created_at DESC LIMIT 1)",
    );

    const res = await api().get('/api/v1/dashboard/summary').set(bearer(w.tokens.admin));
    expect(res.status).toBe(200);
    expect(res.body.totalTickets).toBe(3);
    const status = Object.fromEntries(
      res.body.byStatus.map((s: { status: string; count: number }) => [s.status, s.count]),
    );
    expect(status).toMatchObject({ closed: 1, resolved: 1, open: 1 });
    expect(res.body.byPriority.map((p: { priority: string }) => p.priority).sort()).toEqual(
      ['p2', 'p2', 'p4'].filter((v, i, arr) => arr.indexOf(v) === i),
    );
    expect(res.body.csat).toEqual({ average: 4, responses: 1 });
    expect(res.body.overdueNow).toBe(1);
    expect(res.body.avgResolutionHours).not.toBeNull();
    expect(res.body.slaCompliance.resolutionSample).toBeGreaterThanOrEqual(2);
  });

  it('trend: ทุกวันในช่วงมีข้อมูล (เติม 0) และนับแจ้งใหม่/แก้เสร็จวันนี้', async () => {
    const t = await createTicket(w);
    await finish(t.id);
    const res = await api().get('/api/v1/dashboard/trend').set(bearer(w.tokens.admin));
    expect(res.body).toHaveLength(30);
    const today = res.body.at(-1);
    expect(today).toMatchObject({ created: 1, resolved: 1 });
    expect(res.body[0]).toMatchObject({ created: 0, resolved: 0 });
  });

  it('technicians และ top-assets', async () => {
    const asset = await api()
      .post('/api/v1/assets')
      .set(bearer(w.tokens.admin))
      .send({ assetTag: 'PRN-9', name: 'Laser Printer', categoryId: w.categoryId });
    for (let i = 0; i < 3; i++) await createTicket(w, { assetId: asset.body.id });
    await createTicket(w);
    const t = await createTicket(w);
    await act(w.tokens.tech, t.id, 'claim');

    const techs = await api().get('/api/v1/dashboard/technicians').set(bearer(w.tokens.admin));
    expect(techs.body[0]).toMatchObject({ id: w.users.tech.id, activeTickets: 1 });
    const top = await api().get('/api/v1/dashboard/top-assets').set(bearer(w.tokens.admin));
    expect(top.body[0]).toMatchObject({ assetTag: 'PRN-9', repairCount: 3 });
  });

  it('ช่วงวันที่ไม่ถูกต้อง → 422', async () => {
    const res = await api()
      .get('/api/v1/dashboard/summary?from=2026-12-10&to=2026-12-01')
      .set(bearer(w.tokens.admin));
    expect(res.status).toBe(422);
  });
});

describe('GET /cron/auto-close', () => {
  const call = (secret?: string) =>
    api()
      .get('/api/v1/cron/auto-close')
      .set(secret ? { Authorization: `Bearer ${secret}` } : {});

  it('ไม่มี/ผิด secret → 401', async () => {
    await call().expect(401);
    await call('wrong-secret').expect(401);
  });

  it('ปิดเฉพาะงาน Resolved ที่ครบ 7 วัน + บันทึก audit log โดย "ระบบ"; รันซ้ำไม่ปิดซ้ำ', async () => {
    const old = await createTicket(w);
    const fresh = await createTicket(w);
    await finish(old.id);
    await finish(fresh.id);
    await query("UPDATE tickets SET resolved_at = now() - interval '8 days' WHERE id = $1", [
      old.id,
    ]);

    const res = await call(env.CRON_SECRET);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ closed: 1 });

    const oldDetail = await api().get(`/api/v1/tickets/${old.id}`).set(bearer(w.tokens.user));
    expect(oldDetail.body.status).toBe('closed');
    expect(oldDetail.body.csatScore).toBeNull();
    const freshDetail = await api().get(`/api/v1/tickets/${fresh.id}`).set(bearer(w.tokens.user));
    expect(freshDetail.body.status).toBe('resolved');

    const events = await api().get(`/api/v1/tickets/${old.id}/events`).set(bearer(w.tokens.user));
    expect(events.body.at(-1)).toMatchObject({ toValue: 'closed', actor: null });
    expect((await call(env.CRON_SECRET)).body).toEqual({ closed: 0 });
  });
});
