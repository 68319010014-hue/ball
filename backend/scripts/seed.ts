import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { addBusinessMinutes, businessMinutesBetween } from '../src/domain/business-hours.js';
import { calculatePriority } from '../src/domain/priority.js';
import { computeDueDates } from '../src/domain/sla.js';
import { bangkokYear, formatTicketNo } from '../src/domain/ticket-number.js';
import type { HoldReason, Level, Priority, Status } from '../src/domain/types.js';
import { buildPgConfig } from '../src/db/connection.js';
import * as D from './seed-data/thai.js';

/**
 * Seed ข้อมูล demo: วิทยาลัยอาชีวศึกษาสมมติ
 * - วันที่ทั้งหมดคำนวณ "ย้อนจากเวลาที่รัน" → dashboard 30 วันล่าสุดมีข้อมูลเสมอ
 * - ใช้ฟังก์ชัน SLA / เวลาทำการตัวเดียวกับระบบจริง (src/domain) ข้อมูลจึงสอดคล้องกับกฎธุรกิจ
 * - ใช้ตัวสุ่มแบบกำหนด seed (ผลซ้ำได้) — ต่างกันเฉพาะวันที่ตามวันที่รัน
 */

// ---------- ตัวช่วยสุ่ม ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261222);
const between = (a: number, b: number) => a + rnd() * (b - a);
const int = (a: number, b: number) => Math.floor(between(a, b + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
const chance = (p: number) => rnd() < p;
function weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r <= 0) return item;
  }
  return items[0]![0];
}

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const biz = (d: Date, minutes: number) => addBusinessMinutes(d, Math.max(1, Math.round(minutes)));

type Queryable = Pick<Client, 'query'>;

interface EventRow {
  at: Date;
  actor: string | null;
  type: 'created' | 'status_changed' | 'assigned' | 'unassigned' | 'priority_changed';
  from: string | null;
  to: string | null;
  note: string | null;
}

interface CommentRow {
  at: Date;
  author: string;
  body: string;
  visibility: 'public' | 'internal';
}

interface TicketPlan {
  createdAt: Date;
  title: string;
  description: string;
  categoryId: number;
  locationId: number;
  assetId: number | null;
  impact: Level;
  urgency: Level;
  priority: Priority;
  status: Status;
  requesterId: string;
  assigneeId: string | null;
  holdReason: HoldReason | null;
  resolutionNote: string | null;
  cancelReason: string | null;
  reopenCount: number;
  responseDueAt: Date;
  resolutionDueAt: Date;
  slaPausedAt: Date | null;
  slaPausedMinutes: number;
  firstAssignedAt: Date | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  cancelledAt: Date | null;
  csatScore: number | null;
  csatComment: string | null;
  updatedAt: Date;
  events: EventRow[];
  comments: CommentRow[];
}

const POLICIES: Record<Priority, { responseMinutes: number; resolutionMinutes: number }> = {
  p1: { responseMinutes: 30, resolutionMinutes: 240 },
  p2: { responseMinutes: 60, resolutionMinutes: 480 },
  p3: { responseMinutes: 240, resolutionMinutes: 1440 },
  p4: { responseMinutes: 480, resolutionMinutes: 2400 },
};
const ADJACENT: Record<Priority, Priority[]> = {
  p1: ['p2'],
  p2: ['p1', 'p3'],
  p3: ['p2', 'p4'],
  p4: ['p3'],
};

interface World {
  admin: string;
  technicians: string[];
  users: string[];
  locationIds: number[];
  assets: Array<{
    id: number;
    categoryId: number;
    locationId: number | null;
    categoryName: string;
  }>;
  categories: Array<{ id: number; name: string }>;
}

type Target = 'open' | 'assigned' | 'in_progress' | 'on_hold' | 'resolved' | 'closed' | 'cancelled';

/** สร้าง "เส้นเวลา" ของ ticket หนึ่งใบ ถ้าไม่ลงตัวกับ "ตอนนี้" ตามสถานะเป้าหมาย คืน null (ให้สุ่มใหม่) */
function planTicket(
  w: World,
  target: Target,
  now: Date,
  opts: { reopen: boolean; problemAssets: World['assets'] },
): TicketPlan | null {
  const events: EventRow[] = [];
  const comments: CommentRow[] = [];

  // --- ข้อมูลพื้นฐาน ---
  const useAsset = chance(0.7);
  const asset = useAsset ? (chance(0.35) ? pick(opts.problemAssets) : pick(w.assets)) : null;
  const category = asset ? { id: asset.categoryId, name: asset.categoryName } : pick(w.categories);
  const templates = D.TICKET_TEMPLATES[category.name] ?? D.TICKET_TEMPLATES.Other!;
  const tpl = pick(templates);
  const locationId = asset?.locationId ?? pick(w.locationIds);

  const impact = weighted<Level>([
    ['low', 55],
    ['medium', 32],
    ['high', 13],
  ]);
  const urgency = weighted<Level>([
    ['low', 30],
    ['medium', 45],
    ['high', 25],
  ]);
  const finalPriority = calculatePriority(impact, urgency);
  const priorityChange = chance(0.1) ? pick(ADJACENT[finalPriority]) : null; // ถ้ามี = priority เดิมก่อนถูกปรับ
  const policy = POLICIES[finalPriority];
  const requesterId = pick(w.users);
  const tech = pick(w.technicians);

  // --- เวลาสร้าง (สุ่มแล้วตรวจกับสถานะเป้าหมายด้านล่าง) ---
  const windowDays: Record<Target, [number, number]> = {
    open: [0.02, 9],
    assigned: [0.1, 9],
    in_progress: [0.5, 12],
    on_hold: [2, 14],
    resolved: [0.5, 12],
    closed: [9, 44],
    cancelled: [1, 30],
  };
  const [lo, hi] = windowDays[target];
  let createdAt = new Date(now.getTime() - between(lo, hi) * DAY);
  if (chance(0.85)) createdAt = new Date(addBusinessMinutes(createdAt, 1).getTime() - MIN);
  if (createdAt.getTime() > now.getTime() - 5 * MIN) createdAt = new Date(now.getTime() - 5 * MIN);

  const latest = now.getTime() - 5 * MIN;
  const ok = (d: Date) => d.getTime() <= latest;

  events.push({
    at: createdAt,
    actor: requesterId,
    type: 'created',
    from: null,
    to: 'open',
    note: `Priority ${(priorityChange ?? finalPriority).toUpperCase()}`,
  });

  const finish = (
    patch: Partial<TicketPlan> & Pick<TicketPlan, 'status'>,
    paused = 0,
  ): TicketPlan => {
    const due = computeDueDates({ createdAt, policy, pausedMinutes: paused });
    events.sort((a, b) => a.at.getTime() - b.at.getTime());
    comments.sort((a, b) => a.at.getTime() - b.at.getTime());
    const lastAt = events.at(-1)!.at;
    const plan: TicketPlan = {
      createdAt,
      title: tpl.title,
      description: tpl.description,
      categoryId: category.id,
      locationId,
      assetId: asset?.id ?? null,
      impact,
      urgency,
      priority: finalPriority,
      requesterId,
      assigneeId: null,
      holdReason: null,
      resolutionNote: null,
      cancelReason: null,
      reopenCount: 0,
      responseDueAt: due.responseDueAt,
      resolutionDueAt: due.resolutionDueAt,
      slaPausedAt: null,
      slaPausedMinutes: paused,
      firstAssignedAt: null,
      resolvedAt: null,
      closedAt: null,
      cancelledAt: null,
      csatScore: null,
      csatComment: null,
      updatedAt: lastAt,
      events,
      comments,
      ...patch,
    };
    // priority ถูกปรับ → บันทึก audit (จาก priority เดิม → ปัจจุบัน) ตอนงานเริ่มดำเนินการ
    if (priorityChange && plan.firstAssignedAt) {
      const at = plus(plan.firstAssignedAt, between(10, 90) * MIN);
      if (ok(at)) {
        events.push({
          at,
          actor: plan.assigneeId ?? w.admin,
          type: 'priority_changed',
          from: priorityChange,
          to: finalPriority,
          note: pick(['ประเมินผลกระทบใหม่หลังตรวจหน้างาน', 'ผู้ใช้ยืนยันว่ากระทบงานมากกว่าที่แจ้ง']),
        });
        events.sort((a, b) => a.at.getTime() - b.at.getTime());
        plan.updatedAt = events.at(-1)!.at;
      }
    }
    return plan;
  };

  const addComments = (from: Date, to: Date, assignee: string) => {
    const span = to.getTime() - from.getTime();
    if (span < 10 * MIN) return;
    const n = int(0, 3);
    for (let i = 0; i < n; i++) {
      const at = new Date(from.getTime() + span * between(0.1, 0.95));
      if (!ok(at)) continue;
      const fromRequester = chance(0.4);
      comments.push({
        at,
        author: fromRequester ? requesterId : assignee,
        body: pick(fromRequester ? D.COMMENTS_FROM_REQUESTER : D.COMMENTS_FROM_TECH),
        visibility: 'public',
      });
    }
    if (chance(0.25)) {
      const at = new Date(from.getTime() + span * between(0.2, 0.9));
      if (ok(at))
        comments.push({
          at,
          author: assignee,
          body: pick(D.INTERNAL_NOTES),
          visibility: 'internal',
        });
    }
  };

  // --- open ---
  if (target === 'open') return ok(createdAt) ? finish({ status: 'open' }) : null;

  // --- cancelled ---
  if (target === 'cancelled') {
    const fromOpen = chance(0.6);
    if (fromOpen) {
      const at = plus(createdAt, between(10, 600) * MIN);
      if (!ok(at)) return null;
      const reason = pick(D.CANCEL_REASONS);
      events.push({
        at,
        actor: requesterId,
        type: 'status_changed',
        from: 'open',
        to: 'cancelled',
        note: reason,
      });
      return finish({ status: 'cancelled', cancelReason: reason, cancelledAt: at });
    }
    const assignedAt = biz(createdAt, policy.responseMinutes * between(0.1, 0.9));
    const at = plus(assignedAt, between(30, 2000) * MIN);
    if (!ok(at)) return null;
    events.push({
      at: assignedAt,
      actor: tech,
      type: 'status_changed',
      from: 'open',
      to: 'assigned',
      note: null,
    });
    events.push({
      at: assignedAt,
      actor: tech,
      type: 'assigned',
      from: null,
      to: 'tech',
      note: 'รับงานเอง',
    });
    const reason = pick(D.CANCEL_REASONS);
    events.push({
      at,
      actor: w.admin,
      type: 'status_changed',
      from: 'assigned',
      to: 'cancelled',
      note: reason,
    });
    return finish({
      status: 'cancelled',
      assigneeId: tech,
      firstAssignedAt: assignedAt,
      cancelReason: reason,
      cancelledAt: at,
    });
  }

  // --- ตั้งแต่ assigned เป็นต้นไป ---
  const assignedBy = chance(0.3) ? w.admin : tech; // 30% Admin มอบหมายให้
  const respFactor = weighted<number>([
    [between(0.1, 0.9), 80],
    [between(1.05, 2.5), 20],
  ]); // ~20% รับงานช้ากว่า SLA
  const assignedAt = biz(createdAt, policy.responseMinutes * respFactor);
  if (!ok(assignedAt)) return null;

  // บางใบเคยถูกคืนงานกลับคิวก่อน (ช่างคนแรกติดงาน) แล้วมีช่างคนอื่นรับต่อ
  const hadRelease = chance(0.06) && w.technicians.length > 1;
  let assignee: string;
  const firstAssignedAt = assignedAt;
  let effectiveAssignedAt = assignedAt;
  if (hadRelease) {
    const first = tech;
    assignee = pick(w.technicians.filter((t) => t !== first));
    const releaseAt = plus(assignedAt, between(20, 120) * MIN);
    effectiveAssignedAt = biz(releaseAt, between(10, 90));
    if (!ok(effectiveAssignedAt)) return null;
    events.push({
      at: assignedAt,
      actor: first,
      type: 'status_changed',
      from: 'open',
      to: 'assigned',
      note: null,
    });
    events.push({
      at: assignedAt,
      actor: first,
      type: 'assigned',
      from: null,
      to: 'tech',
      note: 'รับงานเอง',
    });
    events.push({
      at: releaseAt,
      actor: first,
      type: 'status_changed',
      from: 'assigned',
      to: 'open',
      note: 'ติดงานอื่น',
    });
    events.push({
      at: releaseAt,
      actor: first,
      type: 'unassigned',
      from: 'tech',
      to: null,
      note: 'ติดงานอื่น',
    });
    events.push({
      at: effectiveAssignedAt,
      actor: assignee,
      type: 'status_changed',
      from: 'open',
      to: 'assigned',
      note: null,
    });
    events.push({
      at: effectiveAssignedAt,
      actor: assignee,
      type: 'assigned',
      from: null,
      to: 'tech',
      note: 'รับงานเอง',
    });
  } else {
    events.push({
      at: assignedAt,
      actor: assignedBy,
      type: 'status_changed',
      from: 'open',
      to: 'assigned',
      note: null,
    });
    events.push({
      at: assignedAt,
      actor: assignedBy,
      type: 'assigned',
      from: null,
      to: 'tech',
      note: assignedBy === w.admin ? 'มอบหมายโดย Admin' : 'รับงานเอง',
    });
    assignee = assignedBy === w.admin ? tech : assignedBy;
  }

  if (target === 'assigned')
    return finish({ status: 'assigned', assigneeId: assignee, firstAssignedAt });

  const startedAt = biz(effectiveAssignedAt, between(10, 180));
  if (!ok(startedAt)) return null;
  events.push({
    at: startedAt,
    actor: assignee,
    type: 'status_changed',
    from: 'assigned',
    to: 'in_progress',
    note: null,
  });

  const workTotal =
    policy.resolutionMinutes *
    weighted<number>([
      [between(0.15, 0.9), 72],
      [between(1.05, 1.6), 28],
    ]);
  const withHold = target === 'on_hold' || chance(0.3);
  let paused = 0;
  let workStart = startedAt;

  if (withHold) {
    const holdReason: HoldReason = pick([
      'waiting_parts',
      'waiting_parts',
      'waiting_requester',
      'waiting_vendor',
    ] as HoldReason[]);
    const holdAt = biz(startedAt, workTotal * between(0.2, 0.5));
    if (!ok(holdAt)) return null;
    events.push({
      at: holdAt,
      actor: assignee,
      type: 'status_changed',
      from: 'in_progress',
      to: 'on_hold',
      note: holdReason,
    });
    addComments(startedAt, holdAt, assignee);
    if (target === 'on_hold') {
      return finish({
        status: 'on_hold',
        assigneeId: assignee,
        firstAssignedAt,
        holdReason,
        slaPausedAt: holdAt,
      });
    }
    const holdLen = between(300, 1800);
    const resumeAt = biz(holdAt, holdLen);
    if (!ok(resumeAt)) return null;
    paused += businessMinutesBetween(holdAt, resumeAt);
    events.push({
      at: resumeAt,
      actor: assignee,
      type: 'status_changed',
      from: 'on_hold',
      to: 'in_progress',
      note: null,
    });
    workStart = resumeAt;
  }

  if (target === 'in_progress') {
    addComments(startedAt, now, assignee);
    return finish({ status: 'in_progress', assigneeId: assignee, firstAssignedAt }, paused);
  }

  const resolvedAt = biz(workStart, withHold ? workTotal * 0.6 : workTotal);
  if (!ok(resolvedAt)) return null;
  events.push({
    at: resolvedAt,
    actor: assignee,
    type: 'status_changed',
    from: 'in_progress',
    to: 'resolved',
    note: tpl.fix,
  });
  addComments(startedAt, resolvedAt, assignee);

  let finalResolvedAt = resolvedAt;
  let reopenCount = 0;
  if (opts.reopen) {
    const reopenAt = plus(resolvedAt, between(2, 30) * 60 * MIN);
    const resolved2 = biz(reopenAt, between(90, 700));
    if (!ok(resolved2)) return null;
    paused += businessMinutesBetween(resolvedAt, reopenAt);
    reopenCount = 1;
    events.push({
      at: reopenAt,
      actor: requesterId,
      type: 'status_changed',
      from: 'resolved',
      to: 'in_progress',
      note: pick(D.REOPEN_REASONS),
    });
    events.push({
      at: resolved2,
      actor: assignee,
      type: 'status_changed',
      from: 'in_progress',
      to: 'resolved',
      note: `${tpl.fix} (แก้ไขซ้ำ)`,
    });
    finalResolvedAt = resolved2;
  }

  const common = {
    assigneeId: assignee,
    firstAssignedAt,
    resolutionNote: tpl.fix,
    reopenCount,
    resolvedAt: finalResolvedAt,
    slaPausedAt: finalResolvedAt,
  };

  if (target === 'resolved') {
    const age = (now.getTime() - finalResolvedAt.getTime()) / DAY;
    if (age > 6.5) return null; // ยังไม่ถึง 7 วัน (ไม่งั้น cron ปิดอัตโนมัติ)
    return finish({ status: 'resolved', ...common }, paused);
  }

  // closed: ส่วนใหญ่เจ้าของปิดเอง บางใบระบบปิดให้เมื่อครบ 7 วัน
  const autoClosed = chance(0.12);
  const closedAt = autoClosed
    ? plus(finalResolvedAt, 7 * DAY + between(1, 4) * 60 * MIN)
    : plus(finalResolvedAt, between(0.3, 5) * DAY);
  if (!ok(closedAt)) return null;
  if (autoClosed) {
    events.push({
      at: closedAt,
      actor: null,
      type: 'status_changed',
      from: 'resolved',
      to: 'closed',
      note: 'ปิดอัตโนมัติ: Resolved ครบ 7 วันโดยผู้แจ้งไม่ตอบ',
    });
    return finish({ status: 'closed', ...common, closedAt }, paused);
  }
  const rated = chance(0.8);
  const score = rated
    ? weighted<number>([
        [5, 45],
        [4, 30],
        [3, 15],
        [2, 7],
        [1, 3],
      ])
    : null;
  events.push({
    at: closedAt,
    actor: requesterId,
    type: 'status_changed',
    from: 'resolved',
    to: 'closed',
    note: score ? `CSAT ${score}/5` : null,
  });
  return finish(
    {
      status: 'closed',
      ...common,
      closedAt,
      csatScore: score,
      csatComment: score && chance(0.5) ? pick(D.CSAT_COMMENTS[score]!) : null,
    },
    paused,
  );
}

// ---------- ตัวเขียนลง DB ----------
async function insertPeople(db: Queryable, now: Date) {
  const hash = await bcrypt.hash(D.DEMO_PASSWORD, 10);
  const joined = new Date(now.getTime() - 120 * DAY);

  const deps: Record<string, number> = {};
  for (const name of D.DEPARTMENTS) {
    const { rows } = await db.query<{ id: number }>(
      'INSERT INTO departments (name) VALUES ($1) RETURNING id',
      [name],
    );
    deps[name] = rows[0]!.id;
  }

  const addUser = async (
    email: string,
    name: string,
    role: string,
    phone: string | null,
    dep: number | null,
  ) => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, phone, department_id, role, created_at, last_login_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        `${email}@${D.DEMO_DOMAIN}`,
        hash,
        name,
        phone,
        dep,
        role,
        joined,
        new Date(now.getTime() - between(0, 3) * DAY),
      ],
    );
    return rows[0]!.id;
  };

  const admin = await addUser(
    'admin',
    'ผู้ดูแลระบบ (Admin)',
    'admin',
    '081-000-0000',
    deps['ฝ่ายบริหาร']!,
  );
  const technicians: string[] = [];
  for (const [i, t] of D.TECHNICIANS.entries()) {
    technicians.push(
      await addUser(`tech${i + 1}`, t.name, 'technician', t.phone, deps['แผนกเทคโนโลยีสารสนเทศ']!),
    );
  }
  const users: string[] = [];
  for (let i = 1; i <= 25; i++) {
    const name = `${pick(['นาย', 'นาง', 'นางสาว'])}${D.FIRST_NAMES[(i * 7) % D.FIRST_NAMES.length]} ${D.LAST_NAMES[(i * 3) % D.LAST_NAMES.length]}`;
    users.push(
      await addUser(
        `user${String(i).padStart(2, '0')}`,
        name,
        'user',
        `082-${String(100 + i).padStart(3, '0')}-${String(1000 + i * 7).slice(-4)}`,
        deps[D.DEPARTMENTS[i % D.DEPARTMENTS.length]!]!,
      ),
    );
  }
  return { admin, technicians, users };
}

async function insertMasterData(db: Queryable, now: Date) {
  const categories = (
    await db.query<{ id: number; name: string }>('SELECT id, name FROM categories ORDER BY id')
  ).rows;
  const catId = (name: string) => categories.find((c) => c.name === name)!.id;

  const locationIds: number[] = [];
  for (const b of D.BUILDINGS) {
    for (const [room, name] of b.rooms) {
      const floor = Number(room.charAt(0)) > 3 ? 1 : Number(room.charAt(1)) > 1 ? 2 : 1;
      const { rows } = await db.query<{ id: number }>(
        'INSERT INTO locations (building, floor, room, name) VALUES ($1, $2, $3, $4) RETURNING id',
        [b.name, floor, room, name],
      );
      locationIds.push(rows[0]!.id);
    }
  }

  const assets: World['assets'] = [];
  const counters: Record<string, number> = {};
  for (const locationId of locationIds) {
    const n = int(3, 6);
    for (let i = 0; i < n; i++) {
      const [name, cat, brand, model, prefix] = pick(D.ASSET_MODELS);
      counters[prefix] = (counters[prefix] ?? 0) + 1;
      const tag = `${prefix}-${String(counters[prefix]).padStart(3, '0')}`;
      const retired = chance(0.04);
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO assets (asset_tag, name, category_id, brand, model, serial_number, location_id, status, purchased_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          tag,
          name,
          catId(cat),
          brand,
          model,
          `SN${int(100000, 999999)}`,
          locationId,
          retired ? 'retired' : 'active',
          new Date(now.getTime() - int(200, 2000) * DAY).toISOString().slice(0, 10),
        ],
      );
      if (!retired)
        assets.push({ id: rows[0]!.id, categoryId: catId(cat), locationId, categoryName: cat });
    }
  }
  return { categories, locationIds, assets };
}

async function insertTicket(db: Queryable, p: TicketPlan, ticketNo: string) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO tickets (ticket_no, title, description, category_id, location_id, asset_id, impact, urgency, priority,
       status, requester_id, assignee_id, hold_reason, resolution_note, cancel_reason, reopen_count,
       response_due_at, resolution_due_at, sla_paused_at, sla_paused_minutes, first_assigned_at, resolved_at,
       closed_at, cancelled_at, csat_score, csat_comment, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
     RETURNING id`,
    [
      ticketNo,
      p.title,
      p.description,
      p.categoryId,
      p.locationId,
      p.assetId,
      p.impact,
      p.urgency,
      p.priority,
      p.status,
      p.requesterId,
      p.assigneeId,
      p.holdReason,
      p.resolutionNote,
      p.cancelReason,
      p.reopenCount,
      p.responseDueAt,
      p.resolutionDueAt,
      p.slaPausedAt,
      p.slaPausedMinutes,
      p.firstAssignedAt,
      p.resolvedAt,
      p.closedAt,
      p.cancelledAt,
      p.csatScore,
      p.csatComment,
      p.createdAt,
      p.updatedAt,
    ],
  );
  const id = rows[0]!.id;

  // ชื่อช่างใน audit log: 'tech' = ชื่อของ assignee ของใบนี้ (หรือช่างที่ทำรายการ)
  const names = new Map(
    (await db.query<{ id: string; full_name: string }>('SELECT id, full_name FROM users')).rows.map(
      (u) => [u.id, u.full_name],
    ),
  );
  for (const e of p.events) {
    const label = (v: string | null) => (v === 'tech' ? (names.get(e.actor ?? '') ?? v) : v);
    await db.query(
      'INSERT INTO ticket_events (ticket_id, actor_id, event_type, from_value, to_value, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [id, e.actor, e.type, label(e.from), label(e.to), e.note, e.at],
    );
  }
  for (const c of p.comments) {
    await db.query(
      'INSERT INTO ticket_comments (ticket_id, author_id, body, visibility, created_at) VALUES ($1,$2,$3,$4,$5)',
      [id, c.author, c.body, c.visibility, c.at],
    );
  }
}

export async function seedDatabase(
  db: Queryable,
  now = new Date(),
  log: (msg: string) => void = console.log,
) {
  log('กำลังสร้างผู้ใช้และแผนก...');
  const people = await insertPeople(db, now);
  log('กำลังสร้างสถานที่และครุภัณฑ์...');
  const master = await insertMasterData(db, now);
  const world: World = { ...people, ...master };

  // ครุภัณฑ์ที่ "ซ่อมบ่อย" 8 ชิ้น (เล่าเรื่องใน dashboard: ควรเปลี่ยนเครื่อง)
  const problemAssets = [...world.assets].sort(() => rnd() - 0.5).slice(0, 8);

  const targets: Array<[Target, number]> = [
    ['closed', 72],
    ['resolved', 12],
    ['in_progress', 17],
    ['on_hold', 9],
    ['assigned', 10],
    ['open', 18],
    ['cancelled', 12],
  ];
  const plans: TicketPlan[] = [];
  for (const [target, count] of targets) {
    let made = 0;
    let attempts = 0;
    while (made < count && attempts < count * 400) {
      attempts += 1;
      // ประมาณ 10% ของงานที่แก้เสร็จแล้วถูกเจ้าของ reopen หนึ่งครั้ง
      const reopen = (target === 'closed' || target === 'resolved') && chance(0.1);
      const plan = planTicket(world, target, now, { reopen, problemAssets });
      if (plan) {
        plans.push(plan);
        made += 1;
      }
    }
    if (made < count) throw new Error(`สร้าง ticket สถานะ ${target} ได้ ${made}/${count} ใบ`);
  }

  log(`กำลังบันทึก ticket ${plans.length} ใบ พร้อมประวัติและคอมเมนต์...`);
  plans.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const counters = new Map<number, number>();
  for (const plan of plans) {
    const year = bangkokYear(plan.createdAt);
    const n = (counters.get(year) ?? 0) + 1;
    counters.set(year, n);
    await insertTicket(db, plan, formatTicketNo(year, n));
  }
  for (const [year, last] of counters) {
    await db.query(
      'INSERT INTO ticket_counters (year, last_number) VALUES ($1, $2) ON CONFLICT (year) DO UPDATE SET last_number = $2',
      [year, last],
    );
  }
  return { tickets: plans.length };
}

// ---------- รันเป็นคำสั่ง: npm run db:seed ----------
if (
  import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` ||
  process.argv[1]?.endsWith('seed.ts')
) {
  const { config } = await import('dotenv');
  config({ quiet: true });
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    console.error('ไม่พบ MIGRATION_DATABASE_URL หรือ DATABASE_URL ใน .env');
    process.exit(1);
  }
  const client = new Client(buildPgConfig(url));
  await client.connect();
  try {
    const { rows } = await client.query<{ n: string }>('SELECT count(*) AS n FROM users');
    if (Number(rows[0]?.n) > 0) {
      console.error('ฐานข้อมูลนี้มีข้อมูลอยู่แล้ว ถ้าต้องการล้างแล้วสร้างใหม่ ให้ใช้: npm run db:reset');
      process.exit(1);
    }
    await client.query('BEGIN');
    const result = await seedDatabase(client);
    await client.query('COMMIT');
    console.log(`✔ เสร็จแล้ว: สร้าง ticket ${result.tickets} ใบ`);
    console.log(
      `  ล็อกอินทดสอบ: admin@${D.DEMO_DOMAIN} / tech1@${D.DEMO_DOMAIN} / user01@${D.DEMO_DOMAIN}`,
    );
    console.log(`  รหัสผ่านของทุกบัญชี demo: ${D.DEMO_PASSWORD}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}
