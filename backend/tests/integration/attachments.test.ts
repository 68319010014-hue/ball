import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { setStorage } from '../../src/lib/storage.js';
import { closePool, resetDb } from '../helpers/db.js';
import { FakeStorage } from '../helpers/fake-storage.js';
import { api, bearer } from '../helpers/http.js';
import { act, createTicket, setupWorld, type World } from '../helpers/tickets.js';

let w: World;
let storage: FakeStorage;
beforeEach(async () => {
  await resetDb();
  w = await setupWorld();
  storage = new FakeStorage();
  setStorage(storage);
});
afterAll(async () => {
  setStorage(undefined);
  await closePool();
});

const file = { fileName: 'photo.jpg', mimeType: 'image/jpeg', sizeBytes: 200_000 };

async function attach(
  token: string,
  ticketId: string,
  overrides: Partial<typeof file> = {},
  uploaded = true,
) {
  const req = await api()
    .post(`/api/v1/tickets/${ticketId}/attachments/upload-url`)
    .set(bearer(token))
    .send({ ...file, ...overrides });
  if (req.status !== 200) return { req };
  if (uploaded)
    storage.put(req.body.storagePath, { sizeBytes: file.sizeBytes, mimeType: file.mimeType });
  const confirm = await api()
    .post(`/api/v1/tickets/${ticketId}/attachments`)
    .set(bearer(token))
    .send({ storagePath: req.body.storagePath, fileName: file.fileName });
  return { req, confirm };
}

describe('รูปแนบ', () => {
  it('ขอ upload URL → อัปโหลด → ยืนยัน → ดูผ่าน signed URL และมีใน audit log', async () => {
    const t = await createTicket(w);
    const { req, confirm } = await attach(w.tokens.user, t.id);
    expect(req.body.storagePath).toMatch(new RegExp(`^tickets/${t.id}/[0-9a-f-]{36}\\.jpg$`));
    expect(req.body.uploadUrl).toContain('upload');
    expect(confirm!.status).toBe(201);
    expect(confirm!.body.url).toContain('download');
    expect(confirm!.body).not.toHaveProperty('storagePath');

    const list = await api().get(`/api/v1/tickets/${t.id}/attachments`).set(bearer(w.tokens.user));
    expect(list.body).toHaveLength(1);
    const events = await api().get(`/api/v1/tickets/${t.id}/events`).set(bearer(w.tokens.user));
    expect(events.body.at(-1).eventType).toBe('attachment_added');
  });

  it('ชนิดไฟล์/ขนาดไม่ถูกต้อง → 422', async () => {
    const t = await createTicket(w);
    expect((await attach(w.tokens.user, t.id, { mimeType: 'application/pdf' })).req.status).toBe(
      422,
    );
    expect((await attach(w.tokens.user, t.id, { sizeBytes: 6 * 1024 * 1024 })).req.status).toBe(
      422,
    );
  });

  it('ไม่อัปโหลดจริงแล้วกดยืนยัน → 422, ขนาดจริงเกิน 5 MB → 422, path ของ ticket อื่น → 422', async () => {
    const t = await createTicket(w);
    const other = await createTicket(w);
    expect((await attach(w.tokens.user, t.id, {}, false)).confirm!.status).toBe(422);

    const req = await api()
      .post(`/api/v1/tickets/${t.id}/attachments/upload-url`)
      .set(bearer(w.tokens.user))
      .send(file);
    storage.put(req.body.storagePath, { sizeBytes: 9 * 1024 * 1024, mimeType: 'image/jpeg' });
    const big = await api()
      .post(`/api/v1/tickets/${t.id}/attachments`)
      .set(bearer(w.tokens.user))
      .send({ storagePath: req.body.storagePath, fileName: 'a.jpg' });
    expect(big.status).toBe(422);

    const foreign = await api()
      .post(`/api/v1/tickets/${other.id}/attachments`)
      .set(bearer(w.tokens.user))
      .send({ storagePath: req.body.storagePath, fileName: 'a.jpg' });
    expect(foreign.status).toBe(422);
  });

  it('แนบได้ไม่เกิน 5 รูปต่อ ticket', async () => {
    const t = await createTicket(w);
    for (let i = 0; i < 5; i++)
      expect((await attach(w.tokens.user, t.id)).confirm!.status).toBe(201);
    expect((await attach(w.tokens.user, t.id)).req.status).toBe(422);
  });

  it('สิทธิ์: ช่างเจ้าของงานแนบได้, คนนอกมองไม่เห็น (404), ปิดงานแล้วแนบไม่ได้ (403)', async () => {
    const t = await createTicket(w);
    expect((await attach(w.tokens.tech, t.id)).req.status).toBe(403); // ยังเป็นงานในคิว
    await act(w.tokens.tech, t.id, 'claim');
    expect((await attach(w.tokens.tech, t.id)).confirm!.status).toBe(201);
    expect((await attach(w.tokens.otherUser, t.id)).req.status).toBe(404);

    await act(w.tokens.admin, t.id, 'cancel', { reason: 'ทดสอบ' });
    expect((await attach(w.tokens.user, t.id)).req.status).toBe(403);
  });
});
