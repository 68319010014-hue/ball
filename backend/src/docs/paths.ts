import type { RouteConfig } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { HOLD_REASONS, PRIORITIES, ROLES, STATUSES } from '../domain/types.js';
import * as auth from '../schemas/auth.js';
import * as att from '../schemas/attachments.js';
import * as master from '../schemas/master.js';
import * as tk from '../schemas/tickets.js';
import { ProblemDetails, registry } from './openapi.js';

/**
 * คำอธิบาย endpoint ทั้งหมดสำหรับ Swagger (/api/docs)
 * ใช้ Zod schema ตัวเดียวกับที่ตรวจข้อมูลจริง → เอกสารไม่คลาดเคลื่อนจากโค้ด
 * ส่วน query string เขียนแยกแบบเรียบง่าย (schema จริงมีการแปลงค่า ซึ่งเอกสารไม่ต้องแสดง)
 */
registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'ล็อกอินที่ POST /auth/login แล้วนำ accessToken มาใส่ (กดปุ่ม Authorize)',
});

type Who = 'public' | 'any' | 'user' | 'technician' | 'admin' | 'tech/admin' | 'owner/tech/admin';
interface Doc {
  method: RouteConfig['method'];
  path: string;
  tag: string;
  summary: string;
  who?: Who;
  body?: z.ZodType;
  query?: z.ZodObject;
  params?: z.ZodObject;
  status?: number;
  description?: string;
}

const idParam = z.object({ id: z.string().uuid().describe('ID ของ ticket / ผู้ใช้') });
const intId = z.object({ id: z.number().int().describe('รหัส (ตัวเลข)') });
const page = {
  page: z.number().int().optional().describe('หน้าที่ (เริ่ม 1)'),
  pageSize: z.number().int().optional().describe('จำนวนต่อหน้า (สูงสุด 100)'),
};
const anyObject = z.object({}).passthrough();

function doc(d: Doc) {
  const who = d.who ?? 'any';
  const status = d.status ?? 200;
  registry.registerPath({
    method: d.method,
    path: d.path,
    tags: [d.tag],
    summary: d.summary,
    description:
      [d.description, who === 'public' ? undefined : `สิทธิ์: ${who}`].filter(Boolean).join('\n\n') ||
      undefined,
    ...(who !== 'public' && { security: [{ bearerAuth: [] }] }),
    request: {
      ...(d.params && { params: d.params }),
      ...(d.query && { query: d.query }),
      ...(d.body && {
        body: { content: { 'application/json': { schema: d.body } }, required: true },
      }),
    },
    responses: {
      [status]:
        status === 204
          ? { description: 'สำเร็จ (ไม่มีเนื้อหา)' }
          : { description: 'สำเร็จ', content: { 'application/json': { schema: anyObject } } },
      ...(who !== 'public' && {
        401: {
          description: 'ยังไม่ได้ล็อกอิน / token หมดอายุ',
          content: { 'application/problem+json': { schema: ProblemDetails } },
        },
      }),
      ...(who !== 'public' &&
        who !== 'any' && {
          403: {
            description: 'ไม่มีสิทธิ์',
            content: { 'application/problem+json': { schema: ProblemDetails } },
          },
        }),
      ...(d.body && {
        422: {
          description: 'ข้อมูลไม่ถูกต้อง',
          content: { 'application/problem+json': { schema: ProblemDetails } },
        },
      }),
    },
  });
}

// ---------- Auth ----------
doc({
  method: 'post',
  path: '/auth/register',
  tag: 'Auth',
  who: 'public',
  summary: 'สมัครสมาชิก (ได้ role user เสมอ)',
  body: auth.registerBody,
  status: 201,
});
doc({
  method: 'post',
  path: '/auth/login',
  tag: 'Auth',
  who: 'public',
  summary: 'ล็อกอิน → access token (JSON) + refresh token (httpOnly cookie)',
  body: auth.loginBody,
  description: 'ล็อกอินผิดซ้ำเกิน 5 ครั้งใน 15 นาทีจะถูกบล็อก (429)',
});
doc({
  method: 'post',
  path: '/auth/refresh',
  tag: 'Auth',
  who: 'public',
  summary: 'ต่ออายุ access token ด้วย refresh cookie (หมุนเปลี่ยน refresh token ใหม่ทุกครั้ง)',
});
doc({
  method: 'post',
  path: '/auth/logout',
  tag: 'Auth',
  who: 'public',
  summary: 'ออกจากระบบ (ยกเลิก refresh token)',
  status: 204,
});
doc({ method: 'get', path: '/auth/me', tag: 'Auth', summary: 'ข้อมูลของตัวเอง' });
doc({
  method: 'patch',
  path: '/auth/me',
  tag: 'Auth',
  summary: 'แก้ชื่อ เบอร์โทร แผนก',
  body: auth.updateMeBody,
});
doc({
  method: 'post',
  path: '/auth/change-password',
  tag: 'Auth',
  summary: 'เปลี่ยนรหัสผ่าน (ยกเลิก session เดิมทั้งหมด)',
  body: auth.changePasswordBody,
});

// ---------- Tickets ----------
const listQuery = z.object({
  ...page,
  view: z
    .enum(['queue', 'mine'])
    .optional()
    .describe('เฉพาะช่าง: queue = คิวที่ยังไม่มีเจ้าของ, mine = งานของฉัน'),
  q: z.string().optional().describe('ค้นหาในหัวข้อ/เลขที่/รายละเอียด'),
  status: z
    .string()
    .optional()
    .describe(`คั่นด้วย , เช่น open,assigned (ค่า: ${STATUSES.join(', ')})`),
  priority: z.enum(PRIORITIES).optional(),
  categoryId: z.number().int().optional(),
  locationId: z.number().int().optional(),
  assetId: z.number().int().optional(),
  assigneeId: z.string().uuid().optional().describe('เฉพาะ Admin'),
  requesterId: z.string().uuid().optional().describe('เฉพาะ Admin'),
  overdue: z.boolean().optional().describe('เฉพาะงานที่เกิน SLA'),
  sort: z.enum(['createdAt', 'updatedAt', 'priority', 'resolutionDueAt', 'ticketNo']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});
doc({
  method: 'get',
  path: '/tickets',
  tag: 'Tickets',
  summary: 'รายการ ticket (ค้นหา/กรอง/เรียง/แบ่งหน้า)',
  query: listQuery,
  description:
    'User เห็นของตัวเอง, ช่างเลือก view=queue/mine, Admin เห็นทั้งหมด ผลลัพธ์รูปแบบ `{ data, meta }`',
});
doc({
  method: 'post',
  path: '/tickets',
  tag: 'Tickets',
  who: 'user',
  summary: 'แจ้งซ่อม (คำนวณ priority จาก Impact × Urgency, ออกเลข TKT-ปี-xxxx, ตั้ง SLA)',
  body: tk.createTicketBody,
  status: 201,
});
doc({
  method: 'get',
  path: '/tickets/{id}',
  tag: 'Tickets',
  summary: 'รายละเอียด ticket + SLA + allowedActions (ปุ่มที่ผู้ดูกดได้)',
  params: idParam,
});
doc({
  method: 'patch',
  path: '/tickets/{id}',
  tag: 'Tickets',
  who: 'user',
  summary: 'เจ้าของแก้ไขข้อมูล (เฉพาะตอน Open)',
  params: idParam,
  body: tk.updateTicketBody,
});
const actions: Array<[string, string, Who, z.ZodType | undefined]> = [
  ['claim', 'ช่างรับงานจากคิว: Open → Assigned (ชนกันได้คนเดียว)', 'technician', undefined],
  ['release', 'คืนงานกลับคิว: Assigned → Open', 'tech/admin', undefined],
  ['assign', 'Admin มอบหมาย/เปลี่ยนช่าง', 'admin', tk.assignBody],
  ['start', 'เริ่มทำงาน: Assigned → In Progress', 'tech/admin', undefined],
  [
    'hold',
    `พักงาน: In Progress → On Hold (เหตุผล: ${HOLD_REASONS.join(', ')}) นาฬิกา SLA หยุด`,
    'tech/admin',
    tk.holdBody,
  ],
  ['resume', 'ทำต่อ: On Hold → In Progress (นาฬิกา SLA เดินต่อ)', 'tech/admin', undefined],
  ['resolve', 'แก้เสร็จ: In Progress → Resolved (ต้องมีวิธีแก้)', 'tech/admin', tk.resolveBody],
  [
    'close',
    'ปิดงาน: Resolved → Closed (เจ้าของให้คะแนน CSAT 1–5 ได้)',
    'owner/tech/admin',
    tk.closeBody,
  ],
  ['reopen', 'เปิดใหม่: Resolved → In Progress (กลับไปหาช่างคนเดิม)', 'user', tk.reopenBody],
  [
    'cancel',
    'ยกเลิก (ต้องมีเหตุผล) เจ้าของยกเลิกได้ตอน Open, Admin ได้ก่อน Resolved',
    'owner/tech/admin',
    tk.cancelBody,
  ],
];
for (const [name, summary, who, body] of actions) {
  doc({
    method: 'post',
    path: `/tickets/{id}/${name}`,
    tag: 'Ticket actions',
    summary,
    who,
    params: idParam,
    ...(body && { body }),
    description: 'ผ่าน state machine: ข้ามขั้นหรือไม่มีสิทธิ์ตอบ 409/403',
  });
}
doc({
  method: 'patch',
  path: '/tickets/{id}/priority',
  tag: 'Ticket actions',
  who: 'tech/admin',
  summary: 'ปรับ priority พร้อมเหตุผล (คำนวณ SLA ใหม่ + บันทึก audit log)',
  params: idParam,
  body: tk.priorityBody,
});
doc({
  method: 'get',
  path: '/tickets/{id}/events',
  tag: 'Tickets',
  summary: 'ประวัติ (audit log) แก้ไม่ได้',
  params: idParam,
});
doc({
  method: 'get',
  path: '/tickets/{id}/comments',
  tag: 'Comments',
  summary: 'คอมเมนต์ (User ไม่เห็นหมายเหตุภายใน)',
  params: idParam,
});
doc({
  method: 'post',
  path: '/tickets/{id}/comments',
  tag: 'Comments',
  summary: 'เพิ่มคอมเมนต์ / หมายเหตุภายใน (visibility=internal เฉพาะช่าง/Admin)',
  params: idParam,
  body: tk.commentBody,
  status: 201,
});
doc({
  method: 'get',
  path: '/tickets/{id}/attachments',
  tag: 'Attachments',
  summary: 'รายการรูปแนบ + signed URL สำหรับดู (อายุ 10 นาที)',
  params: idParam,
});
doc({
  method: 'post',
  path: '/tickets/{id}/attachments/upload-url',
  tag: 'Attachments',
  summary: `ขอ signed upload URL (jpg/png/webp ≤ 5 MB, ไม่เกิน ${att.MAX_ATTACHMENTS_PER_TICKET} รูป)`,
  params: idParam,
  body: att.uploadUrlBody,
  description: 'จากนั้น browser PUT ไฟล์ไปที่ uploadUrl โดยตรง แล้วเรียก POST /attachments เพื่อยืนยัน',
});
doc({
  method: 'post',
  path: '/tickets/{id}/attachments',
  tag: 'Attachments',
  summary: 'ยืนยันการอัปโหลด (backend ตรวจไฟล์จริงใน Storage แล้วบันทึก)',
  params: idParam,
  body: att.confirmBody,
  status: 201,
});

// ---------- Users (Admin) ----------
doc({
  method: 'get',
  path: '/users',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'รายการผู้ใช้',
  query: z.object({
    ...page,
    q: z.string().optional(),
    role: z.enum(ROLES).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});
doc({
  method: 'get',
  path: '/users/technicians',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'ช่างทั้งหมด + จำนวนงานค้าง (ใช้ตอนมอบหมาย)',
});
doc({
  method: 'get',
  path: '/users/{id}',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'รายละเอียดผู้ใช้',
  params: idParam,
});
doc({
  method: 'patch',
  path: '/users/{id}/role',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'เปลี่ยน role (ช่างที่มีงานค้าง/ตัวเอง/Admin คนสุดท้ายเปลี่ยนไม่ได้)',
  params: idParam,
  body: z.object({ role: z.enum(ROLES) }),
});
doc({
  method: 'patch',
  path: '/users/{id}/status',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'ปิด/เปิดการใช้งานผู้ใช้ (ไม่มีการลบ)',
  params: idParam,
  body: z.object({ isActive: z.boolean() }),
});
doc({
  method: 'post',
  path: '/users/{id}/reset-password',
  tag: 'Users (Admin)',
  who: 'admin',
  summary: 'รีเซ็ตรหัสผ่าน → ได้รหัสชั่วคราว (แสดงครั้งเดียว) และบังคับเปลี่ยนตอนล็อกอิน',
  params: idParam,
});

// ---------- Master data ----------
const inactive = z.object({
  includeInactive: z.boolean().optional().describe('เฉพาะ Admin: รวมที่ปิดการใช้งาน'),
});
doc({
  method: 'get',
  path: '/departments',
  tag: 'Master data',
  who: 'public',
  summary: 'รายชื่อแผนก (ใช้ในหน้าสมัคร)',
  query: inactive,
});
doc({
  method: 'post',
  path: '/departments',
  tag: 'Master data',
  who: 'admin',
  summary: 'เพิ่มแผนก',
  body: master.departmentBody,
  status: 201,
});
doc({
  method: 'patch',
  path: '/departments/{id}',
  tag: 'Master data',
  who: 'admin',
  summary: 'แก้ไข/ปิดการใช้งานแผนก',
  params: intId,
  body: master.departmentPatch,
});
doc({ method: 'get', path: '/categories', tag: 'Master data', summary: 'หมวดหมู่', query: inactive });
doc({
  method: 'post',
  path: '/categories',
  tag: 'Master data',
  who: 'admin',
  summary: 'เพิ่มหมวดหมู่',
  body: master.categoryBody,
  status: 201,
});
doc({
  method: 'patch',
  path: '/categories/{id}',
  tag: 'Master data',
  who: 'admin',
  summary: 'แก้ไข/ปิดการใช้งานหมวดหมู่',
  params: intId,
  body: master.categoryPatch,
});
doc({
  method: 'get',
  path: '/locations',
  tag: 'Master data',
  summary: 'สถานที่ (อาคาร/ชั้น/ห้อง)',
  query: inactive,
});
doc({
  method: 'post',
  path: '/locations',
  tag: 'Master data',
  who: 'admin',
  summary: 'เพิ่มสถานที่',
  body: master.locationBody,
  status: 201,
});
doc({
  method: 'patch',
  path: '/locations/{id}',
  tag: 'Master data',
  who: 'admin',
  summary: 'แก้ไข/ปิดการใช้งานสถานที่',
  params: intId,
  body: master.locationPatch,
});
doc({
  method: 'get',
  path: '/assets',
  tag: 'Assets',
  summary: 'ทะเบียนครุภัณฑ์ (User เห็นเฉพาะข้อมูลที่ใช้เลือกตอนแจ้งซ่อม)',
  query: z.object({
    ...page,
    q: z.string().optional(),
    categoryId: z.number().int().optional(),
    locationId: z.number().int().optional(),
    status: z.enum(['active', 'retired']).optional(),
  }),
});
doc({
  method: 'get',
  path: '/assets/{id}',
  tag: 'Assets',
  who: 'tech/admin',
  summary: 'รายละเอียดครุภัณฑ์ + ประวัติซ่อมทั้งหมด',
  params: intId,
});
doc({
  method: 'post',
  path: '/assets',
  tag: 'Assets',
  who: 'admin',
  summary: 'เพิ่มครุภัณฑ์',
  body: master.assetBody,
  status: 201,
});
doc({
  method: 'patch',
  path: '/assets/{id}',
  tag: 'Assets',
  who: 'admin',
  summary: 'แก้ไข/ปลดระวางครุภัณฑ์',
  params: intId,
  body: master.assetPatch,
});
doc({
  method: 'get',
  path: '/sla-policies',
  tag: 'SLA',
  summary: 'เกณฑ์ SLA ของแต่ละ priority (นาทีเวลาทำการ)',
});
doc({
  method: 'patch',
  path: '/sla-policies/{priority}',
  tag: 'SLA',
  who: 'admin',
  summary: 'แก้เกณฑ์ SLA (มีผลกับ ticket ใหม่เท่านั้น)',
  params: z.object({ priority: z.enum(PRIORITIES) }),
  body: master.slaPatch,
});

// ---------- Dashboard & system ----------
const range = z.object({
  from: z.string().optional().describe('YYYY-MM-DD (เวลาไทย) ค่าเริ่มต้น 30 วันก่อน'),
  to: z.string().optional().describe('YYYY-MM-DD รวมวันนี้'),
});
doc({
  method: 'get',
  path: '/dashboard/summary',
  tag: 'Dashboard',
  who: 'admin',
  summary: 'สรุปตามสถานะ/หมวดหมู่/priority, เกิน SLA, % ทัน SLA, เวลาเฉลี่ย, CSAT',
  query: range,
});
doc({
  method: 'get',
  path: '/dashboard/trend',
  tag: 'Dashboard',
  who: 'admin',
  summary: 'แนวโน้มรายวัน แจ้งใหม่ vs แก้เสร็จ',
  query: range,
});
doc({
  method: 'get',
  path: '/dashboard/technicians',
  tag: 'Dashboard',
  who: 'admin',
  summary: 'ภาระงานและผลงานของช่างแต่ละคน',
  query: range,
});
doc({
  method: 'get',
  path: '/dashboard/top-assets',
  tag: 'Dashboard',
  who: 'admin',
  summary: 'ครุภัณฑ์ที่ซ่อมบ่อย',
  query: range,
});
registry.registerPath({
  method: 'get',
  path: '/cron/auto-close',
  tags: ['System'],
  summary: 'ปิดงานอัตโนมัติ (Resolved ครบ 7 วัน) — เรียกโดย Vercel Cron เท่านั้น',
  description: 'ต้องส่ง header `Authorization: Bearer <CRON_SECRET>`',
  responses: {
    200: {
      description: 'จำนวนที่ปิด',
      content: { 'application/json': { schema: z.object({ closed: z.number() }) } },
    },
  },
});
