import { randomUUID } from 'node:crypto';
import { query, withTransaction } from '../db/pool.js';
import { canAttach, canViewTicket } from '../domain/permissions.js';
import type { Actor } from '../domain/ticket-state-machine.js';
import type { Status } from '../domain/types.js';
import { AppError } from '../lib/errors.js';
import { getStorage } from '../lib/storage.js';
import {
  ALLOWED_MIME_TYPES,
  MAX_ATTACHMENTS_PER_TICKET,
  MAX_ATTACHMENT_BYTES,
} from '../schemas/attachments.js';
import { addEvent, requireVisibleTicket } from './tickets.service.js';

/**
 * รูปแนบ: อัปโหลดตรงจาก browser เข้า Supabase Storage ผ่าน signed upload URL
 * (เลี่ยงขีดจำกัดขนาด request ~4.5 MB ของ Vercel) แล้วให้ backend "ยืนยัน" ว่าไฟล์อยู่จริงและถูกต้อง
 */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const DOWNLOAD_URL_TTL_SECONDS = 10 * 60;

async function attachmentCount(ticketId: string): Promise<number> {
  const { rows } = await query<{ n: string }>(
    'SELECT count(*) AS n FROM ticket_attachments WHERE ticket_id = $1',
    [ticketId],
  );
  return Number(rows[0]?.n ?? 0);
}

async function requireAttachable(ticketId: string, actor: Actor) {
  const ticket = await requireVisibleTicket(ticketId, actor);
  if (!canAttach(actor, ticket)) {
    throw AppError.forbidden('ไม่สามารถแนบรูปใน ticket นี้ได้ (ไม่ใช่ผู้เกี่ยวข้อง หรืองานปิดแล้ว)');
  }
  return ticket;
}

export async function requestUploadUrl(
  ticketId: string,
  actor: Actor,
  input: { fileName: string; mimeType: string; sizeBytes: number },
) {
  await requireAttachable(ticketId, actor);
  if (
    !(ALLOWED_MIME_TYPES as readonly string[]).includes(input.mimeType) ||
    input.sizeBytes > MAX_ATTACHMENT_BYTES
  ) {
    throw AppError.unprocessable('ไฟล์ไม่ถูกต้อง (รองรับ jpg/png/webp ไม่เกิน 5 MB)');
  }
  if ((await attachmentCount(ticketId)) >= MAX_ATTACHMENTS_PER_TICKET) {
    throw AppError.unprocessable(`แนบรูปได้ไม่เกิน ${MAX_ATTACHMENTS_PER_TICKET} รูปต่อ ticket`);
  }

  // ชื่อไฟล์ใน Storage เป็น UUID เสมอ (ไม่ใช้ชื่อที่ผู้ใช้ตั้ง กัน path แปลก ๆ / ชื่อซ้ำ)
  const storagePath = `tickets/${ticketId}/${randomUUID()}.${EXTENSIONS[input.mimeType]}`;
  const { uploadUrl, token } = await getStorage().createSignedUploadUrl(storagePath);
  return {
    storagePath,
    uploadUrl,
    token,
    method: 'PUT' as const,
    headers: { 'Content-Type': input.mimeType },
  };
}

export async function confirmUpload(
  ticketId: string,
  actor: Actor,
  input: { storagePath: string; fileName: string },
) {
  await requireAttachable(ticketId, actor);
  // path ต้องเป็นของ ticket นี้เท่านั้น (กันแอบอ้างไฟล์ของ ticket อื่น)
  if (!new RegExp(`^tickets/${ticketId}/[0-9a-f-]{36}\\.(jpg|png|webp)$`).test(input.storagePath)) {
    throw AppError.unprocessable('storagePath ไม่ถูกต้อง');
  }

  // ไม่เชื่อค่าที่ client บอก: อ่านขนาดและชนิดจริงจาก Storage
  const info = await getStorage().getObjectInfo(input.storagePath);
  if (!info) throw AppError.unprocessable('ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่');
  if (info.sizeBytes <= 0 || info.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw AppError.unprocessable('ขนาดไฟล์ไม่ถูกต้อง (ไม่เกิน 5 MB)');
  }
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(info.mimeType)) {
    throw AppError.unprocessable('ชนิดไฟล์ไม่ถูกต้อง (รองรับ jpg/png/webp)');
  }

  const id = await withTransaction(async (client) => {
    // ล็อก ticket กันสองคนแนบพร้อมกันจนเกิน 5 รูป และตรวจสถานะซ้ำ
    const { rows: locked } = await client.query<{ status: Status }>(
      'SELECT status FROM tickets WHERE id = $1 FOR UPDATE',
      [ticketId],
    );
    if (!locked[0] || locked[0].status === 'closed' || locked[0].status === 'cancelled') {
      throw AppError.forbidden('งานปิดแล้ว แนบรูปไม่ได้');
    }
    const { rows: count } = await client.query<{ n: string }>(
      'SELECT count(*) AS n FROM ticket_attachments WHERE ticket_id = $1',
      [ticketId],
    );
    if (Number(count[0]?.n) >= MAX_ATTACHMENTS_PER_TICKET) {
      throw AppError.unprocessable(`แนบรูปได้ไม่เกิน ${MAX_ATTACHMENTS_PER_TICKET} รูปต่อ ticket`);
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO ticket_attachments (ticket_id, uploaded_by, storage_path, file_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [ticketId, actor.id, input.storagePath, input.fileName, info.mimeType, info.sizeBytes],
    );
    await addEvent(client, ticketId, actor.id, 'attachment_added', null, input.fileName);
    return inserted.rows[0]!.id;
  }).catch((err: unknown) => {
    if ((err as { code?: string }).code === '23505') throw AppError.conflict('ไฟล์นี้ถูกบันทึกแล้ว');
    throw err;
  });

  return (await listAttachments(ticketId, actor)).find((a) => a.id === id);
}

export async function listAttachments(ticketId: string, actor: Actor) {
  const ticket = await requireVisibleTicket(ticketId, actor);
  if (!canViewTicket(actor, ticket)) throw AppError.notFound('ไม่พบ ticket');
  const { rows } = await query<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storagePath: string;
    createdAt: Date;
    uploadedBy: string;
  }>(
    `SELECT id, file_name AS "fileName", mime_type AS "mimeType", size_bytes AS "sizeBytes",
            storage_path AS "storagePath", created_at AS "createdAt", uploaded_by AS "uploadedBy"
     FROM ticket_attachments WHERE ticket_id = $1 ORDER BY created_at`,
    [ticketId],
  );
  const storage = getStorage();
  return Promise.all(
    rows.map(async ({ storagePath, ...rest }) => ({
      ...rest,
      // bucket เป็น private: ดูรูปได้ผ่าน signed URL อายุสั้นเท่านั้น
      url: await storage.createSignedDownloadUrl(storagePath, DOWNLOAD_URL_TTL_SECONDS),
    })),
  );
}
