import { query } from '../db/pool.js';
import { AppError } from '../lib/errors.js';

/**
 * Dashboard ของ Admin — คำนวณใน SQL ทั้งหมด (ไม่ดึงทุกแถวมาคำนวณใน Node)
 * "ช่วงเวลา" หมายถึง ticket ที่ "สร้าง" ในช่วงนั้น (วันตามเวลาไทย) ยกเว้นตัวเลข "ตอนนี้" ที่ระบุไว้ชัด
 */
export interface Range {
  from: Date;
  to: Date; // ไม่รวมวันสุดท้าย (exclusive)
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BKK = 7 * 60 * 60 * 1000;

/** แปลง from/to (วันที่เวลาไทย) เป็นช่วง UTC; ไม่ระบุ = 30 วันล่าสุดรวมวันนี้ */
export function resolveRange(
  input: { from?: string | undefined; to?: string | undefined },
  now = new Date(),
): Range {
  const startOfTodayBkk = Math.floor((now.getTime() + BKK) / DAY_MS) * DAY_MS - BKK;
  const parse = (s: string) => new Date(`${s}T00:00:00+07:00`);
  const to = input.to
    ? new Date(parse(input.to).getTime() + DAY_MS)
    : new Date(startOfTodayBkk + DAY_MS);
  const from = input.from ? parse(input.from) : new Date(to.getTime() - 30 * DAY_MS);
  if (from >= to) throw AppError.unprocessable('ช่วงวันที่ไม่ถูกต้อง (from ต้องก่อน to)');
  if (to.getTime() - from.getTime() > 366 * DAY_MS)
    throw AppError.unprocessable('เลือกช่วงเวลาได้ไม่เกิน 1 ปี');
  return { from, to };
}

const IN_RANGE = 't.created_at >= $1 AND t.created_at < $2';

export async function summary(range: Range) {
  const p = [range.from, range.to];
  const [status, category, priority, overdue, sla, avg, csat, total] = await Promise.all([
    query(
      `SELECT t.status, count(*)::int AS count FROM tickets t WHERE ${IN_RANGE} GROUP BY t.status`,
      p,
    ),
    query(
      `SELECT c.id, c.name, count(*)::int AS count FROM tickets t JOIN categories c ON c.id = t.category_id
       WHERE ${IN_RANGE} GROUP BY c.id, c.name ORDER BY count DESC, c.name`,
      p,
    ),
    query(
      `SELECT t.priority, count(*)::int AS count FROM tickets t WHERE ${IN_RANGE} GROUP BY t.priority ORDER BY t.priority`,
      p,
    ),
    // งานที่เกิน SLA "ตอนนี้" (ไม่จำกัดช่วง): ยังไม่จบ นาฬิกาไม่หยุด และเลยกำหนด
    query<{ n: number }>(
      `SELECT count(*)::int AS n FROM tickets t
       WHERE t.status IN ('open','assigned','in_progress') AND t.sla_paused_at IS NULL
         AND (now() > t.resolution_due_at OR (t.first_assigned_at IS NULL AND now() > t.response_due_at))`,
    ),
    query<Record<string, number | null>>(
      `SELECT
         count(*) FILTER (WHERE t.first_assigned_at IS NOT NULL OR now() > t.response_due_at)::int AS "responseMeasured",
         count(*) FILTER (WHERE t.first_assigned_at <= t.response_due_at)::int AS "responseMet",
         count(*) FILTER (WHERE t.status <> 'cancelled' AND (t.resolved_at IS NOT NULL
             OR (t.status IN ('open','assigned','in_progress') AND t.sla_paused_at IS NULL AND now() > t.resolution_due_at)))::int AS "resolutionMeasured",
         count(*) FILTER (WHERE t.resolved_at <= t.resolution_due_at)::int AS "resolutionMet"
       FROM tickets t WHERE ${IN_RANGE} AND t.status <> 'cancelled'`,
      p,
    ),
    query<{ hours: string | null }>(
      `SELECT round((avg(extract(epoch FROM (t.resolved_at - t.created_at)) / 3600))::numeric, 1) AS hours
       FROM tickets t WHERE ${IN_RANGE} AND t.resolved_at IS NOT NULL`,
      p,
    ),
    query<{ avg: string | null; n: number }>(
      `SELECT round(avg(t.csat_score)::numeric, 2) AS avg, count(t.csat_score)::int AS n FROM tickets t WHERE ${IN_RANGE}`,
      p,
    ),
    query<{ n: number }>(`SELECT count(*)::int AS n FROM tickets t WHERE ${IN_RANGE}`, p),
  ]);

  const s = sla.rows[0]!;
  const percent = (met: number | null, measured: number | null) =>
    measured ? Math.round(((met ?? 0) / measured) * 1000) / 10 : null;

  return {
    range: { from: range.from, to: range.to },
    totalTickets: total.rows[0]!.n,
    byStatus: status.rows,
    byCategory: category.rows,
    byPriority: priority.rows,
    overdueNow: overdue.rows[0]!.n,
    slaCompliance: {
      responsePercent: percent(s.responseMet ?? 0, s.responseMeasured ?? 0),
      resolutionPercent: percent(s.resolutionMet ?? 0, s.resolutionMeasured ?? 0),
      responseSample: s.responseMeasured,
      resolutionSample: s.resolutionMeasured,
    },
    avgResolutionHours:
      avg.rows[0]?.hours === null || avg.rows[0] === undefined ? null : Number(avg.rows[0].hours),
    csat: {
      average: csat.rows[0]?.avg === null || !csat.rows[0] ? null : Number(csat.rows[0].avg),
      responses: csat.rows[0]?.n ?? 0,
    },
  };
}

/** แนวโน้มรายวัน: แจ้งใหม่ vs แก้เสร็จ (นับตามวันเวลาไทย เติมวันที่ไม่มีข้อมูลเป็น 0) */
export async function trend(range: Range) {
  const { rows } = await query(
    `WITH days AS (
       SELECT d::date AS day FROM generate_series(
         ($1::timestamptz AT TIME ZONE 'Asia/Bangkok')::date,
         (($2::timestamptz - interval '1 second') AT TIME ZONE 'Asia/Bangkok')::date,
         interval '1 day') AS d
     ),
     created AS (
       SELECT (created_at AT TIME ZONE 'Asia/Bangkok')::date AS day, count(*)::int AS n
       FROM tickets WHERE created_at >= $1 AND created_at < $2 GROUP BY 1
     ),
     resolved AS (
       SELECT (resolved_at AT TIME ZONE 'Asia/Bangkok')::date AS day, count(*)::int AS n
       FROM tickets WHERE resolved_at >= $1 AND resolved_at < $2 GROUP BY 1
     )
     SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
            coalesce(created.n, 0) AS created, coalesce(resolved.n, 0) AS resolved
     FROM days LEFT JOIN created USING (day) LEFT JOIN resolved USING (day) ORDER BY days.day`,
    [range.from, range.to],
  );
  return rows;
}

/** ภาระงานและผลงานของช่างแต่ละคน */
export async function technicians(range: Range) {
  const { rows } = await query(
    `SELECT u.id, u.full_name AS "fullName",
            count(t.id) FILTER (WHERE t.status IN ('assigned','in_progress','on_hold'))::int AS "activeTickets",
            count(t.id) FILTER (WHERE t.resolved_at >= $1 AND t.resolved_at < $2)::int AS "resolvedInRange",
            count(t.id) FILTER (WHERE t.status IN ('open','assigned','in_progress') AND t.sla_paused_at IS NULL
              AND now() > t.resolution_due_at)::int AS "overdue",
            round((avg(extract(epoch FROM (t.resolved_at - t.created_at)) / 3600)
              FILTER (WHERE t.resolved_at >= $1 AND t.resolved_at < $2))::numeric, 1)::float AS "avgResolutionHours",
            round((avg(t.csat_score) FILTER (WHERE t.closed_at >= $1 AND t.closed_at < $2))::numeric, 2)::float AS "avgCsat"
     FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id
     WHERE u.role = 'technician' AND u.is_active
     GROUP BY u.id ORDER BY "activeTickets" DESC, u.full_name`,
    [range.from, range.to],
  );
  return rows;
}

/** ครุภัณฑ์ที่ซ่อมบ่อยที่สุด (ในช่วงเวลา) */
export async function topAssets(range: Range, limit = 10) {
  const { rows } = await query(
    `SELECT a.id, a.asset_tag AS "assetTag", a.name, l.name AS "locationName", count(*)::int AS "repairCount",
            max(t.created_at) AS "lastRepairAt"
     FROM tickets t JOIN assets a ON a.id = t.asset_id LEFT JOIN locations l ON l.id = a.location_id
     WHERE ${IN_RANGE}
     GROUP BY a.id, l.name ORDER BY "repairCount" DESC, a.asset_tag LIMIT ${Math.min(limit, 50)}`,
    [range.from, range.to],
  );
  return rows;
}
