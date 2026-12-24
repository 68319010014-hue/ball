import { query } from '../db/pool.js';
import { AppError } from '../lib/errors.js';
import { isForeignKeyViolation, isUniqueViolation } from '../lib/pg-errors.js';
import { likePattern, offsetOf, pageMeta, type PaginationQuery } from '../lib/pagination.js';

/** รวมงานจัดการข้อมูลหลัก: แผนก, หมวดหมู่, สถานที่, ครุภัณฑ์, เกณฑ์ SLA
 *  ข้อมูลที่ถูกอ้างอิงแล้วไม่ลบ ใช้ is_active = false (ปิดการใช้งาน) แทน */

type Fields = Record<string, unknown>;

/** แปลงฟิลด์ camelCase ใน body เป็นคำสั่ง UPDATE (เฉพาะฟิลด์ที่ส่งมา) */
function buildUpdate(
  table: string,
  id: string | number,
  body: Fields,
  columns: Record<string, string>,
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (body[key] !== undefined) {
      values.push(body[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (sets.length === 0) throw AppError.badRequest('ไม่มีข้อมูลให้แก้ไข');
  values.push(id);
  return {
    sql: `UPDATE ${table} SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING id`,
    values,
  };
}

/** แปลง error ของ DB เป็น HTTP error ที่อ่านรู้เรื่อง */
function translate(err: unknown, uniqueMessage: string): never {
  if (isUniqueViolation(err)) throw AppError.conflict(uniqueMessage);
  if (isForeignKeyViolation(err)) throw AppError.unprocessable('ข้อมูลอ้างอิงที่เลือกไม่มีอยู่ในระบบ');
  throw err;
}

async function insertRow<T>(sql: string, values: unknown[], uniqueMessage: string): Promise<T> {
  try {
    const { rows } = await query(sql, values);
    return rows[0] as T;
  } catch (err) {
    return translate(err, uniqueMessage);
  }
}

async function updateRow(
  table: string,
  id: string | number,
  body: Fields,
  columns: Record<string, string>,
  uniqueMessage: string,
) {
  const { sql, values } = buildUpdate(table, id, body, columns);
  try {
    const { rowCount } = await query(sql, values);
    if (!rowCount) throw AppError.notFound('ไม่พบข้อมูลที่ต้องการแก้ไข');
  } catch (err) {
    if (err instanceof AppError) throw err;
    translate(err, uniqueMessage);
  }
}

// ---------- Departments ----------
export async function listDepartments(includeInactive: boolean) {
  const { rows } = await query(
    `SELECT id, name, is_active AS "isActive" FROM departments
     WHERE ($1 OR is_active) ORDER BY name`,
    [includeInactive],
  );
  return rows;
}

export async function createDepartment(body: { name: string; isActive: boolean }) {
  return insertRow(
    'INSERT INTO departments (name, is_active) VALUES ($1, $2) RETURNING id, name, is_active AS "isActive"',
    [body.name, body.isActive],
    'ชื่อแผนกนี้มีอยู่แล้ว',
  );
}

export async function updateDepartment(id: number, body: Fields) {
  await updateRow(
    'departments',
    id,
    body,
    { name: 'name', isActive: 'is_active' },
    'ชื่อแผนกนี้มีอยู่แล้ว',
  );
  return (await listDepartments(true)).find((d) => (d as { id: number }).id === id);
}

// ---------- Categories ----------
const CATEGORY_SELECT = `SELECT id, name, description, sort_order AS "sortOrder", is_active AS "isActive" FROM categories`;

export async function listCategories(includeInactive: boolean) {
  const { rows } = await query(
    `${CATEGORY_SELECT} WHERE ($1 OR is_active) ORDER BY sort_order, name`,
    [includeInactive],
  );
  return rows;
}

export async function createCategory(body: Fields) {
  const row = await insertRow<{ id: number }>(
    `INSERT INTO categories (name, description, sort_order, is_active) VALUES ($1, $2, $3, $4) RETURNING id`,
    [body.name, body.description ?? null, body.sortOrder, body.isActive],
    'ชื่อหมวดหมู่นี้มีอยู่แล้ว',
  );
  return getCategory(row.id);
}

async function getCategory(id: number) {
  const { rows } = await query(`${CATEGORY_SELECT} WHERE id = $1`, [id]);
  if (!rows[0]) throw AppError.notFound('ไม่พบหมวดหมู่');
  return rows[0];
}

export async function updateCategory(id: number, body: Fields) {
  await updateRow(
    'categories',
    id,
    body,
    { name: 'name', description: 'description', sortOrder: 'sort_order', isActive: 'is_active' },
    'ชื่อหมวดหมู่นี้มีอยู่แล้ว',
  );
  return getCategory(id);
}

// ---------- Locations ----------
const LOCATION_SELECT = `SELECT id, building, floor, room, name, is_active AS "isActive" FROM locations`;

export async function listLocations(includeInactive: boolean) {
  const { rows } = await query(
    `${LOCATION_SELECT} WHERE ($1 OR is_active) ORDER BY building, floor, room`,
    [includeInactive],
  );
  return rows;
}

async function getLocation(id: number) {
  const { rows } = await query(`${LOCATION_SELECT} WHERE id = $1`, [id]);
  if (!rows[0]) throw AppError.notFound('ไม่พบสถานที่');
  return rows[0];
}

export async function createLocation(body: Fields) {
  const row = await insertRow<{ id: number }>(
    `INSERT INTO locations (building, floor, room, name, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [body.building, body.floor ?? null, body.room, body.name, body.isActive],
    'มีห้องนี้ในอาคารนี้อยู่แล้ว',
  );
  return getLocation(row.id);
}

export async function updateLocation(id: number, body: Fields) {
  await updateRow(
    'locations',
    id,
    body,
    { building: 'building', floor: 'floor', room: 'room', name: 'name', isActive: 'is_active' },
    'มีห้องนี้ในอาคารนี้อยู่แล้ว',
  );
  return getLocation(id);
}

// ---------- Assets ----------
const ASSET_SELECT = `
  SELECT a.id, a.asset_tag AS "assetTag", a.name, a.category_id AS "categoryId", c.name AS "categoryName",
         a.brand, a.model, a.serial_number AS "serialNumber", a.location_id AS "locationId",
         l.name AS "locationName", a.status, a.purchased_at::text AS "purchasedAt", a.notes
  FROM assets a
  JOIN categories c ON c.id = a.category_id
  LEFT JOIN locations l ON l.id = a.location_id`;

export interface AssetFilters extends PaginationQuery {
  q?: string | undefined;
  categoryId?: number | undefined;
  locationId?: number | undefined;
  status?: 'active' | 'retired' | undefined;
}

/** ผู้ใช้ทั่วไป (role user) เห็นเฉพาะครุภัณฑ์ที่ใช้งานอยู่ และเฉพาะข้อมูลที่ใช้เลือกตอนแจ้งซ่อม */
export async function listAssets(filters: AssetFilters, restrictedView: boolean) {
  const where: string[] = [];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    values.push(value);
    where.push(sql.replace('?', `$${values.length}`));
  };
  if (restrictedView) where.push("a.status = 'active'");
  else if (filters.status) add('a.status = ?', filters.status);
  if (filters.categoryId) add('a.category_id = ?', filters.categoryId);
  if (filters.locationId) add('a.location_id = ?', filters.locationId);
  if (filters.q) {
    values.push(likePattern(filters.q));
    const n = values.length;
    where.push(`(a.asset_tag ILIKE $${n} OR a.name ILIKE $${n} OR a.serial_number ILIKE $${n})`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const { rows: count } = await query<{ n: string }>(
    `SELECT count(*) AS n FROM assets a ${clause}`,
    values,
  );
  const total = Number(count[0]?.n ?? 0);
  const { rows } = await query(
    `${ASSET_SELECT} ${clause} ORDER BY a.asset_tag LIMIT ${filters.pageSize} OFFSET ${offsetOf(filters)}`,
    values,
  );

  const data = restrictedView
    ? rows.map((r) => ({
        id: r.id,
        assetTag: r.assetTag,
        name: r.name,
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        locationId: r.locationId,
        locationName: r.locationName,
      }))
    : rows;
  return { data, meta: pageMeta(filters, total) };
}

/** รายละเอียดครุภัณฑ์ + ประวัติซ่อมทั้งหมด (สรุป: เลขที่ หัวข้อ วันที่ สถานะ วิธีแก้) */
export async function getAssetWithHistory(id: number) {
  const { rows } = await query(`${ASSET_SELECT} WHERE a.id = $1`, [id]);
  if (!rows[0]) throw AppError.notFound('ไม่พบครุภัณฑ์');
  const { rows: history } = await query(
    `SELECT t.id, t.ticket_no AS "ticketNo", t.title, t.status, t.priority,
            t.created_at AS "createdAt", t.resolved_at AS "resolvedAt", t.resolution_note AS "resolutionNote"
     FROM tickets t WHERE t.asset_id = $1 ORDER BY t.created_at DESC`,
    [id],
  );
  return { ...rows[0], repairCount: history.length, history };
}

const ASSET_COLUMNS = {
  assetTag: 'asset_tag',
  name: 'name',
  categoryId: 'category_id',
  brand: 'brand',
  model: 'model',
  serialNumber: 'serial_number',
  locationId: 'location_id',
  status: 'status',
  purchasedAt: 'purchased_at',
  notes: 'notes',
};

export async function createAsset(body: Fields) {
  const row = await insertRow<{ id: number }>(
    `INSERT INTO assets (asset_tag, name, category_id, brand, model, serial_number, location_id, status, purchased_at, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      body.assetTag,
      body.name,
      body.categoryId,
      body.brand ?? null,
      body.model ?? null,
      body.serialNumber ?? null,
      body.locationId ?? null,
      body.status,
      body.purchasedAt ?? null,
      body.notes ?? null,
    ],
    'รหัสครุภัณฑ์นี้มีอยู่แล้ว',
  );
  return getAssetWithHistory(row.id);
}

export async function updateAsset(id: number, body: Fields) {
  await updateRow('assets', id, body, ASSET_COLUMNS, 'รหัสครุภัณฑ์นี้มีอยู่แล้ว');
  return getAssetWithHistory(id);
}

// ---------- SLA policies ----------
export async function listSlaPolicies() {
  const { rows } = await query(
    `SELECT priority, response_minutes AS "responseMinutes", resolution_minutes AS "resolutionMinutes",
            updated_at AS "updatedAt"
     FROM sla_policies ORDER BY priority`,
  );
  return rows;
}

/** แก้เกณฑ์ SLA — มีผลกับ ticket ใหม่เท่านั้น (ticket เดิมใช้ due date ที่คำนวณไว้แล้ว) */
export async function updateSlaPolicy(
  priority: string,
  body: { responseMinutes: number; resolutionMinutes: number },
  actorId: string,
) {
  const { rowCount } = await query(
    `UPDATE sla_policies SET response_minutes = $1, resolution_minutes = $2, updated_by = $3 WHERE priority = $4`,
    [body.responseMinutes, body.resolutionMinutes, actorId, priority],
  );
  if (!rowCount) throw AppError.notFound('ไม่พบเกณฑ์ SLA');
  return (await listSlaPolicies()).find((p) => (p as { priority: string }).priority === priority);
}
