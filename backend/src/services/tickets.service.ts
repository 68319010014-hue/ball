import type { PoolClient } from 'pg';
import { query, withTransaction } from '../db/pool.js';
import { addBusinessMinutes } from '../domain/business-hours.js';
import {
  canAttach,
  canChangePriority,
  canComment,
  canEditTicket,
  canViewInternalNotes,
  canViewTicket,
  canWriteInternalNote,
} from '../domain/permissions.js';
import { calculatePriority } from '../domain/priority.js';
import { computeDueDates, evaluateSla, pausedBusinessMinutes } from '../domain/sla.js';
import {
  availableActions,
  checkTransition,
  type Actor,
  type TicketAction,
} from '../domain/ticket-state-machine.js';
import { bangkokYear, formatTicketNo } from '../domain/ticket-number.js';
import type { HoldReason, Level, Priority, Status } from '../domain/types.js';
import { AppError } from '../lib/errors.js';
import { isForeignKeyViolation } from '../lib/pg-errors.js';
import { likePattern, offsetOf, pageMeta, type PaginationQuery } from '../lib/pagination.js';

/**
 * Service ของ ticket: SQL + กฎธุรกิจที่ต้องใช้ DB
 * กฎล้วน ๆ (state machine, priority, SLA, สิทธิ์) อยู่ใน src/domain/ และถูกเรียกใช้จากที่นี่
 */

type Db = Pick<PoolClient, 'query'>;

interface TicketRow {
  id: string;
  ticket_no: string;
  title: string;
  description: string;
  category_id: number;
  location_id: number;
  asset_id: number | null;
  impact: Level;
  urgency: Level;
  priority: Priority;
  status: Status;
  requester_id: string;
  assignee_id: string | null;
  hold_reason: HoldReason | null;
  resolution_note: string | null;
  cancel_reason: string | null;
  reopen_count: number;
  response_due_at: Date;
  resolution_due_at: Date;
  sla_paused_at: Date | null;
  sla_paused_minutes: number;
  first_assigned_at: Date | null;
  resolved_at: Date | null;
  closed_at: Date | null;
  cancelled_at: Date | null;
  created_at: Date;
}

// ---------- มุมมอง (view) ที่ส่งกลับให้ frontend ----------
const VIEW_SELECT = `
  SELECT t.id, t.ticket_no AS "ticketNo", t.title, t.description,
         t.category_id AS "categoryId", c.name AS "categoryName",
         t.location_id AS "locationId", l.name AS "locationName", l.building AS "building", l.room AS "room",
         t.asset_id AS "assetId", a.asset_tag AS "assetTag", a.name AS "assetName",
         t.impact, t.urgency, t.priority, t.status,
         t.requester_id AS "requesterId", ru.full_name AS "requesterName",
         t.assignee_id AS "assigneeId", au.full_name AS "assigneeName",
         t.hold_reason AS "holdReason", t.resolution_note AS "resolutionNote", t.cancel_reason AS "cancelReason",
         t.reopen_count AS "reopenCount",
         t.response_due_at AS "responseDueAt", t.resolution_due_at AS "resolutionDueAt",
         t.sla_paused_at AS "slaPausedAt", t.first_assigned_at AS "firstAssignedAt",
         t.resolved_at AS "resolvedAt", t.closed_at AS "closedAt", t.cancelled_at AS "cancelledAt",
         t.csat_score AS "csatScore", t.csat_comment AS "csatComment",
         t.created_at AS "createdAt", t.updated_at AS "updatedAt"
  FROM tickets t
  JOIN categories c ON c.id = t.category_id
  JOIN locations l ON l.id = t.location_id
  JOIN users ru ON ru.id = t.requester_id
  LEFT JOIN users au ON au.id = t.assignee_id
  LEFT JOIN assets a ON a.id = t.asset_id`;

interface ViewRow {
  id: string;
  status: Status;
  requesterId: string;
  assigneeId: string | null;
  responseDueAt: Date;
  resolutionDueAt: Date;
  firstAssignedAt: Date | null;
  resolvedAt: Date | null;
  slaPausedAt: Date | null;
  [key: string]: unknown;
}

/** เติมข้อมูลที่คำนวณได้: สถานะ SLA + สิ่งที่ผู้ดูทำได้กับ ticket นี้ */
function decorate(row: ViewRow, actor: Actor) {
  const subject = { status: row.status, requesterId: row.requesterId, assigneeId: row.assigneeId };
  return {
    ...row,
    sla: evaluateSla({ ...row, now: new Date() }),
    allowedActions: availableActions(subject, actor),
    permissions: {
      canEdit: canEditTicket(actor, subject),
      canComment: canComment(actor, subject),
      canWriteInternalNote: canComment(actor, subject) && canWriteInternalNote(actor),
      canAttach: canAttach(actor, subject),
      canChangePriority: canChangePriority(actor, subject),
    },
  };
}

async function loadView(id: string): Promise<ViewRow | undefined> {
  const { rows } = await query<ViewRow>(`${VIEW_SELECT} WHERE t.id = $1`, [id]);
  return rows[0];
}

/** ดูรายละเอียด ticket — ถ้าไม่มีสิทธิ์ดู ตอบ 404 (ไม่บอกว่ามี ticket นี้อยู่จริง) */
export async function getTicket(id: string, actor: Actor) {
  const row = await loadView(id);
  if (!row || !canViewTicket(actor, row)) throw AppError.notFound('ไม่พบ ticket');
  return decorate(row, actor);
}

/** ใช้ตรวจสิทธิ์ซ้ำ ๆ ใน service อื่น (คอมเมนต์ รูปแนบ) — คืนข้อมูลขั้นต่ำของ ticket */
export async function requireVisibleTicket(id: string, actor: Actor) {
  const { rows } = await query<{
    id: string;
    status: Status;
    requesterId: string;
    assigneeId: string | null;
  }>(
    `SELECT id, status, requester_id AS "requesterId", assignee_id AS "assigneeId" FROM tickets WHERE id = $1`,
    [id],
  );
  const ticket = rows[0];
  if (!ticket || !canViewTicket(actor, ticket)) throw AppError.notFound('ไม่พบ ticket');
  return ticket;
}

// ---------- รายการ + ค้นหา/กรอง/เรียง/แบ่งหน้า ----------
export interface ListFilters extends PaginationQuery {
  view: 'queue' | 'mine';
  q?: string | undefined;
  status?: Status[] | undefined;
  categoryId?: number | undefined;
  locationId?: number | undefined;
  assetId?: number | undefined;
  priority?: Priority | undefined;
  assigneeId?: string | undefined;
  requesterId?: string | undefined;
  overdue?: boolean | undefined;
  sort: 'createdAt' | 'updatedAt' | 'priority' | 'resolutionDueAt' | 'ticketNo';
  order: 'asc' | 'desc';
}

const SORT_COLUMNS: Record<ListFilters['sort'], string> = {
  createdAt: 't.created_at',
  updatedAt: 't.updated_at',
  priority: 't.priority',
  resolutionDueAt: 't.resolution_due_at',
  ticketNo: 't.ticket_no',
};

export async function listTickets(filters: ListFilters, actor: Actor) {
  const where: string[] = [];
  const values: unknown[] = [];
  const add = (condition: (n: number) => string, value: unknown) => {
    values.push(value);
    where.push(condition(values.length));
  };

  // 1) ขอบเขตตามบทบาท (กฎเดียวกับ canViewTicket)
  if (actor.role === 'user') add((n) => `t.requester_id = $${n}`, actor.id);
  else if (actor.role === 'technician') {
    if (filters.view === 'queue') where.push("t.status = 'open'");
    else add((n) => `t.assignee_id = $${n}`, actor.id);
  }

  // 2) ตัวกรองที่ผู้ใช้เลือก
  if (filters.status) add((n) => `t.status = ANY($${n}::ticket_status[])`, filters.status);
  if (filters.categoryId) add((n) => `t.category_id = $${n}`, filters.categoryId);
  if (filters.locationId) add((n) => `t.location_id = $${n}`, filters.locationId);
  if (filters.assetId) add((n) => `t.asset_id = $${n}`, filters.assetId);
  if (filters.priority) add((n) => `t.priority = $${n}`, filters.priority);
  if (filters.assigneeId && actor.role === 'admin')
    add((n) => `t.assignee_id = $${n}`, filters.assigneeId);
  if (filters.requesterId && actor.role === 'admin')
    add((n) => `t.requester_id = $${n}`, filters.requesterId);
  if (filters.q) {
    add(
      (n) => `(t.title ILIKE $${n} OR t.ticket_no ILIKE $${n} OR t.description ILIKE $${n})`,
      likePattern(filters.q),
    );
  }
  if (filters.overdue) {
    // เกิน SLA = งานยังไม่จบ, นาฬิกาไม่ได้หยุด และเลยกำหนด (response ยังไม่มีคนรับ หรือ resolution)
    where.push(`t.status IN ('open', 'assigned', 'in_progress') AND t.sla_paused_at IS NULL
      AND (now() > t.resolution_due_at OR (t.first_assigned_at IS NULL AND now() > t.response_due_at))`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: count } = await query<{ n: string }>(
    `SELECT count(*) AS n FROM tickets t ${clause}`,
    values,
  );

  const orderBy = `${SORT_COLUMNS[filters.sort]} ${filters.order === 'asc' ? 'ASC' : 'DESC'}, t.created_at DESC`;
  const { rows } = await query<ViewRow>(
    `${VIEW_SELECT} ${clause} ORDER BY ${orderBy} LIMIT ${filters.pageSize} OFFSET ${offsetOf(filters)}`,
    values,
  );

  const now = new Date();
  return {
    data: rows.map((r) => ({ ...r, sla: evaluateSla({ ...r, now }) })),
    meta: pageMeta(filters, Number(count[0]?.n ?? 0)),
  };
}

// ---------- ตัวช่วยภายใน ----------
async function addEvent(
  db: Db,
  ticketId: string,
  actorId: string | null,
  type:
    | 'created'
    | 'updated'
    | 'status_changed'
    | 'assigned'
    | 'unassigned'
    | 'priority_changed'
    | 'attachment_added',
  from: string | null,
  to: string | null,
  note: string | null = null,
) {
  await db.query(
    'INSERT INTO ticket_events (ticket_id, actor_id, event_type, from_value, to_value, note) VALUES ($1, $2, $3, $4, $5, $6)',
    [ticketId, actorId, type, from, to, note],
  );
}

async function slaPolicyFor(db: Db, priority: Priority) {
  const { rows } = await db.query<{ response_minutes: number; resolution_minutes: number }>(
    'SELECT response_minutes, resolution_minutes FROM sla_policies WHERE priority = $1',
    [priority],
  );
  if (!rows[0]) throw new Error(`ไม่พบเกณฑ์ SLA ของ ${priority}`);
  return {
    responseMinutes: rows[0].response_minutes,
    resolutionMinutes: rows[0].resolution_minutes,
  };
}

/** ออกเลข ticket ด้วย upsert ที่ Postgres ล็อกแถวให้ → สร้างพร้อมกันกี่คนก็ไม่ซ้ำ */
async function nextTicketNo(db: Db, now: Date): Promise<string> {
  const year = bangkokYear(now);
  const { rows } = await db.query<{ last_number: number }>(
    `INSERT INTO ticket_counters (year, last_number) VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last_number = ticket_counters.last_number + 1
     RETURNING last_number`,
    [year],
  );
  return formatTicketNo(year, rows[0]!.last_number);
}

async function assertMasterData(
  db: Db,
  refs: {
    categoryId?: number | undefined;
    locationId?: number | undefined;
    assetId?: number | null | undefined;
  },
) {
  if (refs.categoryId !== undefined) {
    const { rows } = await db.query('SELECT 1 FROM categories WHERE id = $1 AND is_active', [
      refs.categoryId,
    ]);
    if (!rows[0]) throw AppError.unprocessable('หมวดหมู่ที่เลือกไม่ถูกต้อง');
  }
  if (refs.locationId !== undefined) {
    const { rows } = await db.query('SELECT 1 FROM locations WHERE id = $1 AND is_active', [
      refs.locationId,
    ]);
    if (!rows[0]) throw AppError.unprocessable('สถานที่ที่เลือกไม่ถูกต้อง');
  }
  if (refs.assetId) {
    const { rows } = await db.query("SELECT 1 FROM assets WHERE id = $1 AND status = 'active'", [
      refs.assetId,
    ]);
    if (!rows[0]) throw AppError.unprocessable('ครุภัณฑ์ที่เลือกไม่ถูกต้องหรือปลดระวางแล้ว');
  }
}

// ---------- สร้าง / แก้ไข ----------
export interface CreateTicketInput {
  title: string;
  description: string;
  categoryId: number;
  locationId: number;
  assetId?: number | null | undefined;
  impact: Level;
  urgency: Level;
}

export async function createTicket(input: CreateTicketInput, actor: Actor) {
  const id = await withTransaction(async (client) => {
    await assertMasterData(client, input);
    const now = new Date();
    const priority = calculatePriority(input.impact, input.urgency);
    const due = computeDueDates({ createdAt: now, policy: await slaPolicyFor(client, priority) });
    const ticketNo = await nextTicketNo(client, now);

    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO tickets (ticket_no, title, description, category_id, location_id, asset_id, impact, urgency,
         priority, requester_id, response_due_at, resolution_due_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [
        ticketNo,
        input.title,
        input.description,
        input.categoryId,
        input.locationId,
        input.assetId ?? null,
        input.impact,
        input.urgency,
        priority,
        actor.id,
        due.responseDueAt,
        due.resolutionDueAt,
        now,
      ],
    );
    const ticketId = rows[0]!.id;
    await addEvent(
      client,
      ticketId,
      actor.id,
      'created',
      null,
      'open',
      `Priority ${priority.toUpperCase()}`,
    );
    return ticketId;
  });
  return getTicket(id, actor);
}

/** เจ้าของแก้ข้อมูลได้เฉพาะตอน Open — ถ้าแก้ Impact/Urgency จะคำนวณ priority และ SLA ใหม่ */
export async function updateTicket(id: string, actor: Actor, input: Partial<CreateTicketInput>) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<TicketRow>(
      'SELECT * FROM tickets WHERE id = $1 FOR UPDATE',
      [id],
    );
    const t = rows[0];
    if (
      !t ||
      !canViewTicket(actor, {
        status: t.status,
        requesterId: t.requester_id,
        assigneeId: t.assignee_id,
      })
    ) {
      throw AppError.notFound('ไม่พบ ticket');
    }
    if (
      !canEditTicket(actor, {
        status: t.status,
        requesterId: t.requester_id,
        assigneeId: t.assignee_id,
      })
    ) {
      throw AppError.forbidden('แก้ไขได้เฉพาะเจ้าของ ticket ตอนที่ยังเป็น Open');
    }
    await assertMasterData(client, input);

    const columns: Record<string, string> = {
      title: 'title',
      description: 'description',
      categoryId: 'category_id',
      locationId: 'location_id',
      assetId: 'asset_id',
      impact: 'impact',
      urgency: 'urgency',
    };
    const sets: string[] = [];
    const values: unknown[] = [];
    const changed: string[] = [];
    for (const [key, column] of Object.entries(columns)) {
      const value = (input as Record<string, unknown>)[key];
      if (value !== undefined) {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
        changed.push(key);
      }
    }

    const impact = input.impact ?? t.impact;
    const urgency = input.urgency ?? t.urgency;
    const priority = calculatePriority(impact, urgency);
    if (priority !== t.priority) {
      const due = computeDueDates({
        createdAt: t.created_at,
        policy: await slaPolicyFor(client, priority),
        pausedMinutes: t.sla_paused_minutes,
      });
      values.push(priority, due.responseDueAt, due.resolutionDueAt);
      sets.push(
        `priority = $${values.length - 2}`,
        `response_due_at = $${values.length - 1}`,
        `resolution_due_at = $${values.length}`,
      );
    }

    values.push(id);
    await client.query(
      `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    await addEvent(client, id, actor.id, 'updated', null, null, `แก้ไข: ${changed.join(', ')}`);
    if (priority !== t.priority) {
      await addEvent(
        client,
        id,
        actor.id,
        'priority_changed',
        t.priority,
        priority,
        'คำนวณใหม่จาก Impact/Urgency',
      );
    }
  }).catch((err: unknown) => {
    if (isForeignKeyViolation(err)) throw AppError.unprocessable('ข้อมูลอ้างอิงไม่ถูกต้อง');
    throw err;
  });
  return getTicket(id, actor);
}

// ---------- Action เปลี่ยนสถานะ (ผ่าน state machine ทุกครั้ง) ----------
export interface ActionPayload {
  assigneeId?: string;
  reason?: string;
  note?: string;
  holdReason?: HoldReason;
  resolutionNote?: string;
  csatScore?: number | undefined;
  csatComment?: string | undefined;
}

/**
 * ทำ action กับ ticket ภายใน transaction เดียว:
 * 1) ล็อกแถว (FOR UPDATE) → ถ้ามีสองคนกดรับงานพร้อมกัน คนที่สองต้องรอ แล้วเห็นว่าสถานะเปลี่ยนไปแล้ว (409)
 * 2) ตรวจกับ state machine (สถานะถูกต้อง + มีสิทธิ์)
 * 3) อัปเดต + บันทึก audit log
 */
export async function performAction(
  id: string,
  action: TicketAction,
  actor: Actor,
  payload: ActionPayload = {},
  now: Date = new Date(),
) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<TicketRow>(
      'SELECT * FROM tickets WHERE id = $1 FOR UPDATE',
      [id],
    );
    const t = rows[0];
    const subject = t && {
      status: t.status,
      requesterId: t.requester_id,
      assigneeId: t.assignee_id,
    };
    // ช่างกดรับงานที่เพิ่งถูกคนอื่นรับไปหยก ๆ: ตอบ 409 "ถูกรับไปแล้ว" (ไม่ใช่ 404) เพราะเขาเคยเห็นงานนี้ในคิว
    if (t && action === 'claim' && actor.role === 'technician' && t.status !== 'open') {
      throw AppError.conflict('งานนี้ถูกรับไปแล้ว');
    }
    if (!t || !subject || !canViewTicket(actor, subject)) throw AppError.notFound('ไม่พบ ticket');

    const result = checkTransition(action, subject, actor);
    if (!result.ok) {
      throw result.reason === 'forbidden'
        ? AppError.forbidden(result.message)
        : AppError.conflict(result.message);
    }
    await applyAction(client, t, action, result.to, actor, payload, now);
  });
  return getTicket(id, actor);
}

async function userName(db: Db, userId: string): Promise<string> {
  const { rows } = await db.query<{ full_name: string }>(
    'SELECT full_name FROM users WHERE id = $1',
    [userId],
  );
  return rows[0]?.full_name ?? userId;
}

async function applyAction(
  db: Db,
  t: TicketRow,
  action: TicketAction,
  to: Status,
  actor: Actor,
  p: ActionPayload,
  now: Date,
) {
  const sets: string[] = ['status = $1'];
  const values: unknown[] = [to];
  const set = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  const statusEvent = (note: string | null = null) =>
    addEvent(db, t.id, actor.id, 'status_changed', t.status, to, note);

  /** ปลุกนาฬิกา SLA: ขยาย due date ตามเวลาทำการที่หยุดไป แล้วล้างสถานะหยุด */
  const resumeClock = () => {
    if (!t.sla_paused_at) return;
    const paused = pausedBusinessMinutes(t.sla_paused_at, now);
    set('sla_paused_minutes', t.sla_paused_minutes + paused);
    set('resolution_due_at', addBusinessMinutes(t.resolution_due_at, paused));
    set('sla_paused_at', null);
  };

  switch (action) {
    case 'claim': {
      set('assignee_id', actor.id);
      set('first_assigned_at', t.first_assigned_at ?? now);
      await updateRow();
      await statusEvent();
      await addEvent(
        db,
        t.id,
        actor.id,
        'assigned',
        null,
        await userName(db, actor.id),
        'รับงานเอง',
      );
      return;
    }
    case 'release': {
      set('assignee_id', null);
      await updateRow();
      await statusEvent(p.reason ?? null);
      await addEvent(
        db,
        t.id,
        actor.id,
        'unassigned',
        await userName(db, t.assignee_id!),
        null,
        p.reason ?? 'คืนงานกลับคิว',
      );
      return;
    }
    case 'assign': {
      const { rows } = await db.query<{ id: string; full_name: string }>(
        "SELECT id, full_name FROM users WHERE id = $1 AND role = 'technician' AND is_active",
        [p.assigneeId],
      );
      if (!rows[0]) throw AppError.unprocessable('ต้องเลือกช่างที่ยังใช้งานอยู่');
      if (t.assignee_id === rows[0].id) throw AppError.conflict('งานนี้เป็นของช่างคนนี้อยู่แล้ว');
      const oldName = t.assignee_id ? await userName(db, t.assignee_id) : null;
      set('assignee_id', rows[0].id);
      if (!t.first_assigned_at) set('first_assigned_at', now);
      await updateRow();
      if (to !== t.status) await statusEvent();
      await addEvent(db, t.id, actor.id, 'assigned', oldName, rows[0].full_name, p.note ?? null);
      return;
    }
    case 'start':
      await updateRow();
      await statusEvent();
      return;
    case 'hold': {
      set('hold_reason', p.holdReason);
      set('sla_paused_at', now); // On Hold: หยุดนาฬิกา Resolution
      await updateRow();
      await statusEvent(`${p.holdReason}${p.note ? `: ${p.note}` : ''}`);
      return;
    }
    case 'resume': {
      set('hold_reason', null);
      resumeClock();
      await updateRow();
      await statusEvent();
      return;
    }
    case 'resolve': {
      set('resolution_note', p.resolutionNote);
      set('resolved_at', now);
      set('sla_paused_at', now); // Resolved: หยุดนาฬิกา (ถ้าเจ้าของ reopen จะนับต่อจากเดิม)
      await updateRow();
      await statusEvent(p.resolutionNote ?? null);
      return;
    }
    case 'close': {
      if (p.csatScore !== undefined && actor.id !== t.requester_id) {
        throw AppError.unprocessable('เฉพาะเจ้าของ ticket เท่านั้นที่ให้คะแนนความพึงพอใจได้');
      }
      set('closed_at', now);
      if (p.csatScore !== undefined) {
        set('csat_score', p.csatScore);
        set('csat_comment', p.csatComment ?? null);
      }
      await updateRow();
      await statusEvent(p.csatScore !== undefined ? `CSAT ${p.csatScore}/5` : null);
      return;
    }
    case 'reopen': {
      set('reopen_count', t.reopen_count + 1);
      set('resolved_at', null);
      resumeClock();
      await updateRow();
      await statusEvent(p.reason ?? null);
      return;
    }
    case 'cancel': {
      set('cancel_reason', p.reason);
      set('hold_reason', null); // ยกเลิกตอน On Hold: ล้างเหตุผลการพักงาน (constraint ของตาราง)
      set('cancelled_at', now);
      await updateRow();
      await statusEvent(p.reason ?? null);
      return;
    }
  }

  async function updateRow() {
    values.push(t.id);
    await db.query(`UPDATE tickets SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
  }
}

// ---------- ปรับ priority (ช่างเจ้าของงาน / Admin) ----------
export async function changePriority(id: string, actor: Actor, priority: Priority, reason: string) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<TicketRow>(
      'SELECT * FROM tickets WHERE id = $1 FOR UPDATE',
      [id],
    );
    const t = rows[0];
    const subject = t && {
      status: t.status,
      requesterId: t.requester_id,
      assigneeId: t.assignee_id,
    };
    if (!t || !subject || !canViewTicket(actor, subject)) throw AppError.notFound('ไม่พบ ticket');
    if (!canChangePriority(actor, subject))
      throw AppError.forbidden('คุณไม่มีสิทธิ์ปรับ priority ของ ticket นี้');
    if (priority === t.priority) throw AppError.conflict('Priority นี้ตรงกับของเดิมอยู่แล้ว');

    // คำนวณ due date ใหม่จากเวลาสร้างด้วยเกณฑ์ของ priority ใหม่ (ยังบวกเวลาที่หยุดนับไปแล้วด้วย)
    const due = computeDueDates({
      createdAt: t.created_at,
      policy: await slaPolicyFor(client, priority),
      pausedMinutes: t.sla_paused_minutes,
    });
    await client.query(
      'UPDATE tickets SET priority = $1, response_due_at = $2, resolution_due_at = $3 WHERE id = $4',
      [priority, due.responseDueAt, due.resolutionDueAt, id],
    );
    await addEvent(client, id, actor.id, 'priority_changed', t.priority, priority, reason);
  });
  return getTicket(id, actor);
}

// ---------- Audit log / คอมเมนต์ ----------
export async function listEvents(id: string, actor: Actor) {
  await requireVisibleTicket(id, actor);
  const { rows } = await query(
    `SELECT e.id, e.event_type AS "eventType", e.from_value AS "fromValue", e.to_value AS "toValue",
            e.note, e.created_at AS "createdAt",
            CASE WHEN u.id IS NULL THEN NULL
                 ELSE json_build_object('id', u.id, 'fullName', u.full_name, 'role', u.role) END AS actor
     FROM ticket_events e LEFT JOIN users u ON u.id = e.actor_id
     WHERE e.ticket_id = $1 ORDER BY e.created_at, e.id`,
    [id],
  );
  return rows;
}

export async function listComments(id: string, actor: Actor) {
  await requireVisibleTicket(id, actor);
  const { rows } = await query(
    `SELECT c.id, c.body, c.visibility, c.created_at AS "createdAt",
            json_build_object('id', u.id, 'fullName', u.full_name, 'role', u.role) AS author
     FROM ticket_comments c JOIN users u ON u.id = c.author_id
     WHERE c.ticket_id = $1 AND ($2 OR c.visibility = 'public')
     ORDER BY c.created_at, c.id`,
    [id, canViewInternalNotes(actor)],
  );
  return rows;
}

export async function addComment(
  id: string,
  actor: Actor,
  input: { body: string; visibility: 'public' | 'internal' },
) {
  const ticket = await requireVisibleTicket(id, actor);
  if (!canComment(actor, ticket)) {
    throw AppError.forbidden('ไม่สามารถคอมเมนต์ ticket นี้ได้ (ไม่ใช่ผู้เกี่ยวข้อง หรืองานปิดแล้ว)');
  }
  if (input.visibility === 'internal' && !canWriteInternalNote(actor)) {
    throw AppError.forbidden('หมายเหตุภายในเขียนได้เฉพาะช่างและ Admin');
  }
  const { rows } = await query<{ id: string }>(
    'INSERT INTO ticket_comments (ticket_id, author_id, body, visibility) VALUES ($1, $2, $3, $4) RETURNING id',
    [id, actor.id, input.body, input.visibility],
  );
  const comments = await listComments(id, actor);
  return comments.find((c) => (c as { id: string }).id === rows[0]!.id);
}

export { addEvent };
