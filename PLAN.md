# แผนโครงสร้างโปรเจค it-repair-ticketing

> แผนนี้อ้างอิงข้อตกลงใน [CLAUDE.md](CLAUDE.md) (2026-12-22, ตรวจทานรอบ 2 แล้ว) — รอผู้ใช้ตรวจและพิมพ์ "เริ่มได้" ก่อนเขียนโค้ด
> ชื่อไฟล์/ตาราง/endpoint อาจปรับเล็กน้อยระหว่างเขียนโค้ด แต่โครงหลักจะตามนี้

---

## 1. โครงโฟลเดอร์

```
it-repair-ticketing/
├─ .github/workflows/ci.yml        # GitHub Actions: typecheck + lint + test ทุกครั้งที่ push
├─ .editorconfig  .gitignore  .prettierrc
├─ README.md                       # ภาษาไทย: วิธีติดตั้งและรันในเครื่อง
├─ CLAUDE.md  PLAN.md
│
├─ database/
│  └─ migrations/                  # SQL ล้วน รันตามลำดับเลขไฟล์ (ใช้ได้ทั้ง Supabase และ Postgres ธรรมดาบน CI)
│     ├─ 001_extensions_and_types.sql   # pg_trgm, citext, enum ต่าง ๆ
│     ├─ 002_users_and_auth.sql         # departments, users, refresh_tokens, login_attempts
│     ├─ 003_master_data.sql            # categories, locations, assets
│     ├─ 004_sla_policies.sql
│     ├─ 005_tickets.sql                # ticket_counters, tickets
│     ├─ 006_ticket_activity.sql        # ticket_comments, ticket_attachments, ticket_events
│     ├─ 007_audit_log_guard.sql        # trigger ห้ามแก้/ลบ ticket_events
│     └─ 008_enable_rls.sql             # เปิด RLS ทุกตาราง (ไม่สร้าง policy)
│
├─ backend/
│  ├─ api/index.ts                 # ทางเข้าบน Vercel: export app (ไม่เรียก listen)
│  ├─ src/
│  │  ├─ app.ts                    # สร้าง Express 5 app: middleware + routes
│  │  ├─ server.ts                 # รันในเครื่อง: app.listen()
│  │  ├─ config/env.ts             # อ่านและตรวจ env ด้วย Zod (ขาดตัวไหนแจ้งทันที)
│  │  ├─ db/pool.ts                # pg Pool (max เล็ก เหมาะกับ serverless) + helper withTransaction()
│  │  ├─ lib/                      # logger (pino), errors (AppError → RFC 9457), jwt, password,
│  │  │                            # pagination, cookies, storage (interface + ตัวจริง Supabase)
│  │  ├─ domain/                   # ★ business logic ล้วน ไม่แตะ DB → unit test ง่าย
│  │  │  ├─ ticket-state-machine.ts     # ตาราง transition + ตรวจว่าใครทำอะไรได้
│  │  │  ├─ priority.ts                 # Impact × Urgency → P1–P4
│  │  │  ├─ business-hours.ts           # บวก/นับนาทีเฉพาะเวลาทำการ จ.–ศ. 08:30–16:30 (UTC+7 คงที่)
│  │  │  ├─ sla.ts                      # คำนวณ due date, หยุด/นับต่อ, สถานะเกินกำหนด
│  │  │  └─ permissions.ts              # ใครเห็น/แก้/คอมเมนต์ ticket ไหนได้
│  │  ├─ middleware/               # request-id, authenticate, authorize(roles), require-password-changed,
│  │  │                            # validate(zod), rate-limit, error-handler, not-found
│  │  ├─ schemas/                  # Zod schema ของ request/response (ใช้สร้าง OpenAPI ด้วย)
│  │  ├─ routes/                   # กำหนด path + middleware → เรียก controller
│  │  ├─ controllers/              # อ่าน req → เรียก service → ส่ง res
│  │  ├─ services/                 # SQL + กฎธุรกิจที่ต้องใช้ DB (ใช้ domain/)
│  │  ├─ docs/openapi.ts           # สร้างเอกสาร Swagger จาก Zod schema
│  │  └─ types/express.d.ts        # เพิ่ม req.user
│  ├─ scripts/
│  │  ├─ migrate.ts                # รันไฟล์ใน database/migrations ที่ยังไม่เคยรัน
│  │  ├─ seed.ts + seed-data/      # ข้อมูล demo (TS เพราะต้อง hash รหัสผ่านและคำนวณ SLA)
│  │  └─ reset-db.ts               # ล้างข้อมูล + seed ใหม่
│  ├─ tests/
│  │  ├─ unit/                     # state machine, priority, business hours, SLA, permissions
│  │  ├─ integration/              # auth, tickets workflow, admin, attachments (Supertest)
│  │  └─ helpers/                  # สร้างผู้ใช้ทดสอบ, ล็อกอินได้ cookie, storage ปลอม
│  ├─ .env.example  package.json  tsconfig.json  eslint.config.js  vitest.config.ts
│  └─ vercel.json                  # ส่งทุก path ให้ Express + cron ปิดงานอัตโนมัติ
│
└─ frontend/
   ├─ index.html  vite.config.ts   # dev: proxy /api → backend ในเครื่อง
   ├─ vercel.json                  # rewrite /api/* → URL backend, ที่เหลือ → index.html
   └─ src/
      ├─ main.tsx  App.tsx  index.css    # index.css: Tailwind 4 + DaisyUI 5 + ธีมสว่าง/มืด
      ├─ router.tsx                # เส้นทางทั้งหมด + ป้องกันตาม role
      ├─ api/                      # client.ts (fetch + ต่ออายุ token อัตโนมัติเมื่อได้ 401) + ไฟล์ต่อ resource
      ├─ hooks/                    # TanStack Query hooks เช่น useTickets, useTicket
      ├─ auth/                     # AuthProvider (เก็บ access token ในหน่วยความจำ), RequireAuth, RequireRole
      ├─ components/
      │  ├─ layout/                # AppLayout (DaisyUI drawer + sidebar), Navbar, ThemeToggle
      │  ├─ ui/                    # StatusBadge, PriorityBadge, SlaIndicator, ConfirmDialog, Modal,
      │  │                         # Pagination, FormField, StatCard, EmptyState, Spinner, ToastProvider
      │  ├─ tickets/               # TicketTable, TicketFilters, TicketActions, Timeline, CommentList,
      │  │                         # CommentForm, AttachmentUploader, AttachmentGallery, AssignDialog, CsatForm
      │  └─ charts/                # กราฟ dashboard (Recharts)
      ├─ pages/                    # ดูข้อ 5
      ├─ lib/                      # จัดรูปแบบวันที่ (เวลาไทย), ค่าคงที่ (สี/ป้ายของสถานะ)
      └─ types/                    # type ของข้อมูลจาก API
```

**หมายเหตุการออกแบบ**
- `domain/` แยกจาก `services/`: กฎธุรกิจสำคัญ (state machine, SLA) เป็นฟังก์ชันล้วน ทดสอบได้โดยไม่ต้องมี DB เป็นแนวปฏิบัติสากลและสอนง่าย
- `lib/storage` เป็น interface: ระบบจริงใช้ Supabase Storage ส่วน test ใช้ตัวปลอม (CI ไม่มี Supabase) — สอนเรื่องการแยก dependency ได้ด้วย
- type ฝั่ง frontend เขียนแยกจาก backend (ไม่ทำแพ็กเกจกลาง) เพราะ Vercel build แต่ละโฟลเดอร์แยกกัน การ import ข้ามโฟลเดอร์จะทำให้ deploy ยุ่ง
- seed เขียนเป็น TypeScript ใน `backend/scripts/` เพราะต้องใช้ bcrypt และฟังก์ชันคำนวณ SLA ตัวเดียวกับระบบจริง

---

## 2. ฐานข้อมูล

### 2.1 Enum
| ชื่อ | ค่า |
|---|---|
| `user_role` | `user`, `technician`, `admin` |
| `ticket_status` | `open`, `assigned`, `in_progress`, `on_hold`, `resolved`, `closed`, `cancelled` |
| `level` (Impact/Urgency) | `low`, `medium`, `high` |
| `priority` | `p1`, `p2`, `p3`, `p4` |
| `hold_reason` | `waiting_parts`, `waiting_requester`, `waiting_vendor` |
| `comment_visibility` | `public`, `internal` |
| `asset_status` | `active`, `retired` |

### 2.2 ตาราง (13 ตารางของระบบ + `schema_migrations`)
| ตาราง | คอลัมน์หลัก | หมายเหตุ |
|---|---|---|
| `departments` | id, name, is_active | แผนก เช่น ช่างยนต์, การบัญชี, งานทะเบียน |
| `users` | id (uuid), email (citext, unique), password_hash, full_name, phone, department_id, role, is_active, must_change_password, last_login_at, created_at, updated_at | |
| `refresh_tokens` | id, user_id, token_hash, family_id, expires_at, revoked_at, replaced_by_id, created_at | rotation + จับการใช้ token ซ้ำ (ถ้าเจอ ยกเลิกทั้ง family) |
| `login_attempts` | id, email, ip, succeeded, created_at | rate limit การล็อกอิน (เก็บใน DB เพราะ serverless ไม่มีหน่วยความจำร่วมกัน) |
| `categories` | id, name (unique), description, sort_order, is_active | |
| `locations` | id, building, floor, room, name, is_active | unique (building, room) |
| `assets` | id, asset_tag (unique), category_id, brand, model, serial_number, location_id, status, purchased_at, notes | รหัสครุภัณฑ์ |
| `sla_policies` | priority (PK), response_minutes, resolution_minutes, updated_by, updated_at | นาทีเวลาทำการ |
| `ticket_counters` | year (PK), last_number | ออกเลข TKT ด้วย `INSERT … ON CONFLICT DO UPDATE … RETURNING` (ไม่ซ้ำแม้พร้อมกัน) |
| `tickets` | id (uuid), ticket_no (unique), title, description, category_id, location_id, asset_id (null ได้), impact, urgency, priority, status, requester_id, assignee_id, hold_reason, resolution_note, cancel_reason, reopen_count, response_due_at, resolution_due_at, sla_paused_at, sla_paused_minutes, first_assigned_at, resolved_at, closed_at, cancelled_at, csat_score (1–5), csat_comment, created_at, updated_at | index: status, assignee, requester, created_at, trigram บน title/ticket_no สำหรับค้นหา |
| `ticket_comments` | id, ticket_id, author_id, body, visibility, created_at | |
| `ticket_attachments` | id, ticket_id, uploaded_by, storage_path, file_name, mime_type, size_bytes, created_at | ไฟล์จริงอยู่ใน Supabase Storage |
| `ticket_events` | id, ticket_id, actor_id (null = ระบบ), event_type, from_value, to_value, note, created_at | audit log: trigger ห้าม UPDATE/DELETE |
| `schema_migrations` | filename, applied_at | สร้างโดย script migrate |

### 2.3 ความสัมพันธ์
```
departments 1 ──< users
users       1 ──< refresh_tokens
users       1 ──< tickets (requester_id)        ผู้แจ้ง
users       1 ──< tickets (assignee_id)         ช่างผู้รับผิดชอบ
categories  1 ──< tickets          categories 1 ──< assets
locations   1 ──< tickets          locations  1 ──< assets
assets      1 ──< tickets          (ประวัติซ่อมของครุภัณฑ์)
sla_policies 1 ──< tickets (priority)
tickets     1 ──< ticket_comments / ticket_attachments / ticket_events
users       1 ──< ticket_comments / ticket_attachments / ticket_events (actor)
```

### 2.4 วิธีคิด SLA ใน DB
- **Response due** = เวลาสร้าง + `response_minutes` (เวลาทำการ); ทันถ้า `first_assigned_at` ≤ due
- **Resolution due** = เวลาสร้าง + `resolution_minutes` + `sla_paused_minutes` (เวลาทำการ)
- เข้า On Hold หรือ Resolved: บันทึก `sla_paused_at`
- กลับเป็น In Progress (resume / reopen): บวกเวลาทำการที่หยุดไปเข้า `sla_paused_minutes` แล้วคำนวณ `resolution_due_at` ใหม่ และล้าง `sla_paused_at`
- **เปลี่ยน priority:** คำนวณ due ทั้งสองตัวใหม่จากเวลาสร้างด้วยเกณฑ์ใหม่ (ยังนับเวลาที่หยุดไปถูกต้องเพราะเก็บ `sla_paused_minutes` ไว้)
- **Admin แก้เกณฑ์ SLA:** มีผลกับ ticket ใหม่เท่านั้น ticket เดิมใช้ due date เดิม (แบบระบบจริง)
- **เกินกำหนด** = งานยังไม่จบ, ไม่ได้หยุดนับ และเวลาปัจจุบันเลย due date แล้ว (query ได้ตรง ๆ ไม่ต้องคำนวณทุกแถว)

---

## 3. ข้อกำหนดร่วมของ API

- **รูปแบบ response:** รายการเดี่ยวส่ง object ตรง ๆ; รายการแบบแบ่งหน้าส่ง `{ data: [...], meta: { page, pageSize, total, totalPages } }`
- **Error:** RFC 9457 `{ type, title, status, detail, errors? }` พร้อม `requestId`
- **Auth:** access token ส่งใน header `Authorization: Bearer …`; refresh token อยู่ใน cookie `httpOnly`, `Secure` (production), `SameSite=Lax`, จำกัด path ไว้ที่ `/api/v1/auth`
- **authenticate middleware อ่านผู้ใช้จาก DB ทุก request** (query เดียว) → เปลี่ยน role หรือ deactivate มีผลทันที ไม่ต้องรอ token หมดอายุ
- **must_change_password:** ถ้าเป็น true เรียกได้เฉพาะ `/auth/me`, `/auth/change-password`, `/auth/logout` จนกว่าจะเปลี่ยนรหัส
- deactivate ผู้ใช้ → ยกเลิก refresh token ทั้งหมดของคนนั้นด้วย

---

## 4. API endpoint (prefix `/api/v1`)

สัญลักษณ์: **U** = User, **T** = Technician, **A** = Admin, 🌐 = ไม่ต้องล็อกอิน

### 4.1 Auth
| Method | Path | ใคร | ทำอะไร |
|---|---|---|---|
| POST | `/auth/register` | 🌐 | สมัคร (ได้ role user เสมอ, จำกัดจำนวนครั้ง) |
| POST | `/auth/login` | 🌐 | ล็อกอิน (จำกัดจำนวนครั้งต่ออีเมล/IP) → access token + refresh cookie |
| POST | `/auth/refresh` | 🌐 (cookie) | ต่ออายุ access token + เปลี่ยน refresh token ใหม่ |
| POST | `/auth/logout` | ล็อกอินแล้ว | ยกเลิก refresh token, ลบ cookie |
| GET | `/auth/me` | ล็อกอินแล้ว | ข้อมูลตัวเอง |
| PATCH | `/auth/me` | ล็อกอินแล้ว | แก้ชื่อ เบอร์โทร แผนก |
| POST | `/auth/change-password` | ล็อกอินแล้ว | เปลี่ยนรหัสผ่าน (ยกเลิก refresh token อื่นทั้งหมด) |

### 4.2 Tickets
| Method | Path | ใคร | ทำอะไร |
|---|---|---|---|
| GET | `/tickets` | U T A | รายการ + ค้นหา/กรอง/เรียง/แบ่งหน้า — U เห็นของตัวเอง, T เลือก `view=queue` หรือ `view=mine`, A เห็นทั้งหมด |
| POST | `/tickets` | U | สร้าง (คำนวณ priority, ออกเลข, ตั้ง SLA) |
| GET | `/tickets/:id` | U T A | รายละเอียด (ตามสิทธิ์) |
| PATCH | `/tickets/:id` | U (เจ้าของ, ตอน Open) | แก้ไขข้อมูล (ถ้าแก้ Impact/Urgency → คำนวณ priority และ SLA ใหม่) |
| POST | `/tickets/:id/claim` | T | รับงาน: Open → Assigned |
| POST | `/tickets/:id/release` | T (เจ้าของงาน), A | คืนงาน: Assigned → Open |
| POST | `/tickets/:id/assign` | A | ตอน Open: มอบหมาย → Assigned; ตอน Assigned / In Progress / On Hold: เปลี่ยนช่าง สถานะคงเดิม |
| POST | `/tickets/:id/start` | T (เจ้าของงาน), A | Assigned → In Progress |
| POST | `/tickets/:id/hold` | T (เจ้าของงาน), A | In Progress → On Hold (ต้องมีเหตุผล) |
| POST | `/tickets/:id/resume` | T (เจ้าของงาน), A | On Hold → In Progress |
| POST | `/tickets/:id/resolve` | T (เจ้าของงาน), A | In Progress → Resolved (ต้องมีวิธีแก้) |
| POST | `/tickets/:id/close` | U (เจ้าของ), A | Resolved → Closed (เจ้าของให้คะแนนความพึงพอใจได้) |
| POST | `/tickets/:id/reopen` | U (เจ้าของ) | Resolved → In Progress |
| POST | `/tickets/:id/cancel` | U (เจ้าของ, ตอน Open), A | → Cancelled (ต้องมีเหตุผล) |
| PATCH | `/tickets/:id/priority` | T (เจ้าของงาน), A | ปรับ priority พร้อมเหตุผล (คำนวณ SLA ใหม่) |
| GET | `/tickets/:id/events` | U T A | ประวัติ (audit log) |
| GET | `/tickets/:id/comments` | U T A | คอมเมนต์ (U ไม่เห็นหมายเหตุภายใน) |
| POST | `/tickets/:id/comments` | U (เจ้าของ), T (เจ้าของงาน), A | เพิ่มคอมเมนต์ (T/A เลือกเป็นหมายเหตุภายในได้) — ปิดรับเมื่อ Closed/Cancelled |
| GET | `/tickets/:id/attachments` | U T A | รายการรูป + signed URL สำหรับดู (อายุสั้น) |
| POST | `/tickets/:id/attachments/upload-url` | U (เจ้าของ), T (เจ้าของงาน), A | ขอ signed upload URL (ตรวจจำนวน/ขนาด/ชนิด) — ปิดรับเมื่อ Closed/Cancelled |
| POST | `/tickets/:id/attachments` | U (เจ้าของ), T (เจ้าของงาน), A | ยืนยันอัปโหลด → backend ตรวจว่าไฟล์มีอยู่จริงใน Storage และขนาด/ชนิดถูกต้อง แล้วบันทึกลง DB |

> เลือกใช้ endpoint แยกตาม action (claim, start, resolve…) แทน endpoint เปลี่ยนสถานะตัวเดียว เพราะแต่ละ action มีสิทธิ์และข้อมูลที่ต้องส่งต่างกัน อ่านและสอนง่ายกว่า และทุก action ผ่าน `ticket-state-machine.ts` ตัวเดียวกัน

### 4.3 ผู้ใช้ (Admin)
| Method | Path | ใคร | ทำอะไร |
|---|---|---|---|
| GET | `/users` | A | รายการ + กรอง role/สถานะ/ค้นหา/แบ่งหน้า |
| GET | `/users/technicians` | A | รายชื่อช่าง + จำนวนงานค้าง (ใช้ตอนมอบหมาย) |
| GET | `/users/:id` | A | รายละเอียด |
| PATCH | `/users/:id/role` | A | เปลี่ยน role (ช่างที่มีงานค้างเปลี่ยนไม่ได้) |
| PATCH | `/users/:id/status` | A | deactivate / activate (ช่างที่มีงานค้าง deactivate ไม่ได้) |
| POST | `/users/:id/reset-password` | A | ออกรหัสชั่วคราว + บังคับเปลี่ยนตอนล็อกอินครั้งต่อไป |

กันล็อกตัวเอง: Admin เปลี่ยน role หรือ deactivate **ตัวเอง** ไม่ได้ และระบบต้องเหลือ Admin ที่ active อย่างน้อย 1 คนเสมอ

### 4.4 ข้อมูลหลัก
| Method | Path | ใคร | ทำอะไร |
|---|---|---|---|
| GET | `/departments` | 🌐 | รายชื่อแผนก (ใช้ในหน้าสมัคร) |
| POST, PATCH | `/departments`, `/departments/:id` | A | เพิ่ม/แก้/ปิดการใช้งาน |
| GET | `/categories` | U T A | หมวดหมู่ |
| POST, PATCH | `/categories`, `/categories/:id` | A | เพิ่ม/แก้/ปิดการใช้งาน |
| GET | `/locations` | U T A | สถานที่ |
| POST, PATCH | `/locations`, `/locations/:id` | A | เพิ่ม/แก้/ปิดการใช้งาน |
| GET | `/assets` | U T A | รายการครุภัณฑ์ (U ได้เฉพาะข้อมูลที่ใช้เลือกตอนแจ้ง: รหัส ชื่อ ห้อง; กรองตามห้องได้) |
| GET | `/assets/:id` | T A | รายละเอียด + ประวัติซ่อม |
| POST, PATCH | `/assets`, `/assets/:id` | A | เพิ่ม/แก้/ปลดระวาง |
| GET | `/sla-policies` | U T A | ดูเกณฑ์ SLA |
| PATCH | `/sla-policies/:priority` | A | แก้เกณฑ์ SLA (มีผลกับ ticket ใหม่) |

### 4.5 Dashboard และระบบ
| Method | Path | ใคร | ทำอะไร |
|---|---|---|---|
| GET | `/dashboard/summary` | A | ตัวเลขสรุปในช่วง `from`–`to` (ค่าเริ่มต้น 30 วัน): ตามสถานะ/หมวดหมู่/priority, เกิน SLA, % ทัน SLA, เวลาเฉลี่ย, CSAT เฉลี่ย |
| GET | `/dashboard/trend` | A | แนวโน้มรายวัน (แจ้งใหม่ vs แก้เสร็จ) |
| GET | `/dashboard/technicians` | A | ภาระงานและผลงานของช่างแต่ละคน |
| GET | `/dashboard/top-assets` | A | ครุภัณฑ์ที่ซ่อมบ่อย |
| GET | `/health` | 🌐 | ตรวจว่า API และ DB ทำงาน |
| GET | `/cron/auto-close` | Vercel Cron (`CRON_SECRET`) | ปิดงานที่ Resolved ครบ 7 วัน (ตั้งเวลา 02:00 น. เวลาไทย) |
| GET | `/api/docs` | 🌐 | Swagger UI (นอก `/api/v1`) |

รวมประมาณ 55 endpoint

---

## 5. หน้าจอฝั่ง Frontend (UI ภาษาอังกฤษ)

| Path | ใคร | หน้า |
|---|---|---|
| `/login`, `/register` | ทุกคน | ล็อกอิน / สมัคร |
| `/` | ล็อกอินแล้ว | พาไปหน้าแรกตาม role: U → My Tickets, T → Queue, A → Dashboard |
| `/change-password` | ล็อกอินแล้ว | บังคับเข้าหน้านี้ถ้า `must_change_password` |
| `/tickets` | U T A | รายการ ticket + ตัวกรอง (T มีแท็บ Queue / My Work, A เห็นทั้งหมด) |
| `/tickets/new` | U | ฟอร์มแจ้งซ่อม (เลือกสถานที่ → ครุภัณฑ์ในห้อง ซึ่งเติมหมวดหมู่ให้อัตโนมัติ, ตอบ Impact/Urgency แล้วเห็น priority ทันที, แนบรูป) |
| `/tickets/:id` | U T A | รายละเอียด: ข้อมูล, SLA, ปุ่ม action ตามสิทธิ์, timeline (คอมเมนต์ + ประวัติ), รูปแนบ |
| `/dashboard` | A | การ์ดตัวเลข + กราฟ (Recharts) |
| `/assets`, `/assets/:id` | T A | ทะเบียนครุภัณฑ์ + ประวัติซ่อม (A แก้ไขได้) |
| `/admin/users` | A | จัดการผู้ใช้ (role, deactivate, รีเซ็ตรหัสผ่าน) |
| `/admin/categories`, `/admin/locations`, `/admin/departments` | A | จัดการข้อมูลหลัก |
| `/admin/sla` | A | เกณฑ์ SLA |
| `/profile` | ล็อกอินแล้ว | แก้ข้อมูลตัวเอง + เปลี่ยนรหัสผ่าน |
| `*` | ทุกคน | 404 |

- ปุ่ม action แสดงตามสถานะและ role (เช่น ช่างเห็น "Start Work" เฉพาะงานตัวเองที่เป็น Assigned) โดย backend ตรวจซ้ำเสมอ
- access token เก็บในหน่วยความจำ (ไม่ใช้ localStorage) — รีเฟรชหน้าแล้วเรียก `/auth/refresh` ด้วย cookie เพื่อขอ token ใหม่

---

## 6. การเชื่อมต่อและ deploy ที่ต้องระวัง

| เรื่อง | วิธีทำ | เหตุผล |
|---|---|---|
| ต่อ DB ตอนรันจริง | `DATABASE_URL` = Supabase **transaction pooler** (port 6543), Pool max เล็ก | serverless เปิด connection ใหม่บ่อย ถ้าต่อตรงจะเต็มเร็ว |
| ต่อ DB ตอน migrate/seed | `MIGRATION_DATABASE_URL` = Supabase **session pooler** | direct connection ของ Supabase แพ็กฟรีใช้ได้เฉพาะ IPv6 เน็ตบ้านหลายที่ต่อไม่ได้ |
| Rate limit | เก็บจำนวนครั้งใน `login_attempts` | ตัวนับในหน่วยความจำใช้ไม่ได้บน serverless (แต่ละ request อาจรันคนละเครื่อง) |
| Backend บน Vercel | `backend/vercel.json` rewrite ทุก path → `api/index.ts` + กำหนด cron | ให้ Express จัดการ routing เอง |
| Frontend → Backend | `frontend/vercel.json` ต้องใส่ **URL ของ backend ตรง ๆ** (vercel.json อ่าน env ไม่ได้) | ขั้นตอน deploy: deploy backend ก่อน → เอา URL มาใส่ → deploy frontend |
| Storage bucket | ตั้ง `file_size_limit` 5 MB และ `allowed_mime_types` ที่ตัว bucket | กันที่ปลายทางด้วย ไม่พึ่งแค่การตรวจใน frontend |
| CRON | Vercel ส่ง `Authorization: Bearer <CRON_SECRET>` มา backend ตรวจ | กันคนนอกเรียกปิดงาน |

Env ฝั่ง backend (เพิ่มจาก CLAUDE.md): `MIGRATION_DATABASE_URL`, `CRON_SECRET`

---

## 7. การทดสอบ

- **Unit test** (ไม่ใช้ DB): state machine, priority, business hours (ข้ามเที่ยงคืน, ข้ามวันศุกร์ → จันทร์, สร้างนอกเวลาทำการ), SLA (หยุด/นับต่อ/เปลี่ยน priority), permissions
- **Integration test** (Supertest + DB จริง): รันทีละไฟล์ (ไม่ขนานกัน) เพราะใช้ DB ร่วมกัน; ล้างข้อมูลก่อนแต่ละไฟล์; storage ใช้ตัวปลอม
- ในเครื่องใช้ DB `dev` → รันเสร็จแล้ว seed ใหม่ (`npm run db:reset`) เพื่อให้ข้อมูล demo กลับมา
- บน CI ใช้ Postgres service ของ GitHub Actions (migration เขียนให้ไม่พึ่งของเฉพาะ Supabase)

---

## 8. Seed ข้อมูล demo

- วิทยาลัยอาชีวศึกษาสมมติ: อาคาร/ห้องเรียน/ห้องปฏิบัติการ/สำนักงาน, แผนกสายช่าง สายพาณิชย์ และงานสำนักงาน
- Admin 1, ช่าง 4–5, ผู้ใช้ประมาณ 20–30, ครุภัณฑ์ประมาณ 80–120, ticket ประมาณ 150–200
- **วันที่ทั้งหมดคำนวณย้อนจากวันที่รัน seed** → dashboard 30 วันล่าสุดมีข้อมูลเสมอไม่ว่าจะรันเมื่อไร
- ticket ที่ Resolved อยู่ให้มีอายุไม่เกิน 7 วัน (ไม่งั้น cron จะปิดหมด); มีงานเกิน SLA, งาน On Hold รออะไหล่, งาน reopen, คะแนนความพึงพอใจหลายระดับ, ครุภัณฑ์ที่ซ่อมซ้ำหลายครั้ง
- บัญชี demo (รหัสผ่านตั้งต้น) เขียนไว้ใน README

---

## 9. ลำดับการเขียนโค้ด

แต่ละช่วงจบแล้วรันหรือทดสอบได้ และ commit แยกกัน

| ช่วง | งาน | ผลที่ตรวจได้ |
|---|---|---|
| 0 | `git init`, ไฟล์ตั้งค่าที่ root, โครง backend/frontend, TypeScript, ESLint, Prettier | `npm run lint` ผ่าน |
| 1 | **(ผู้ใช้สมัคร Supabase + สร้าง project `dev`)** migrations + script migrate | ตารางขึ้นใน Supabase |
| 2 | แกน backend: env, pool, logger, error handler, request id, health, Swagger | เปิด `/api/v1/health` และ `/api/docs` ได้ |
| 3 | `domain/` + unit test + **GitHub Actions CI** | unit test ผ่าน, CI พร้อมใช้ตั้งแต่ต้น |
| 4 | Auth ครบชุด + middleware + rate limit + integration test | สมัคร/ล็อกอิน/ต่ออายุ token ผ่าน Swagger ได้ |
| 5 | ข้อมูลหลัก (departments, categories, locations, assets, SLA) + จัดการผู้ใช้ | CRUD ผ่าน Swagger |
| 6 | Tickets: สร้าง, รายการ/กรอง/แบ่งหน้า, action ทุกตัว, priority, comments, events + integration test ทั้ง workflow | วงจรงานครบตั้งแต่แจ้งจนปิด |
| 7 | รูปแนบ: bucket private, signed upload/view URL | อัปโหลดและดูรูปได้ |
| 8 | Dashboard + cron ปิดงานอัตโนมัติ | ตัวเลขถูกต้องตาม test |
| 9 | Seed ข้อมูล demo | dashboard มีตัวเลขเล่าเรื่องได้ |
| 10 | Frontend: ตั้งค่า Tailwind + DaisyUI, layout, auth flow, หน้า ticket, หน้า admin, dashboard | ใช้งานได้ครบทุก role ในเบราว์เซอร์ |
| 11 | README + ตรวจทานทั้งระบบ | รันตาม README บนเครื่องใหม่ได้ |
| 12 | คู่มือ HTML → พาผู้ใช้ deploy | ระบบออนไลน์บน Vercel |

---

## 10. จุดที่เพิ่มหรือตีความจากข้อตกลง (รอผู้ใช้ยืนยันพร้อมแผน)
1. **ตาราง `departments`** ให้ Admin จัดการ แทนการพิมพ์แผนกเอง (ข้อมูลไม่สะกดต่างกัน, หน้าสมัครเลือกจากรายการ)
2. **บังคับเปลี่ยนรหัสผ่าน** หลัง Admin รีเซ็ตให้
3. **ผู้สร้าง ticket** เป็น User เท่านั้นตามบรีฟ (ช่างและ Admin ไม่สร้าง)
4. **แนบรูปได้:** เจ้าของ ticket, ช่างเจ้าของงาน (เช่น รูปหลังซ่อม) และ Admin
5. **ตรวจจับ refresh token ถูกขโมย:** ถ้า token เก่าถูกใช้ซ้ำ ยกเลิก token ทั้งชุดของผู้ใช้นั้น
6. **ประวัติซ่อมในหน้าครุภัณฑ์:** ช่างเห็นรายการสรุป (เลขที่ หัวข้อ วันที่ สถานะ วิธีแก้) ของทุกงาน แต่เปิดรายละเอียดเต็มได้เฉพาะงานที่ตัวเองมีสิทธิ์ (ตามกฎ "ช่างดูคิวและงานของตัวเอง")
7. **คอมเมนต์:** ช่างคอมเมนต์ได้เฉพาะงานของตัวเอง (งานในคิวดูได้อย่างเดียว); ปิดรับคอมเมนต์และรูปเมื่องาน Closed/Cancelled (ถ้ามีปัญหาอีกให้แจ้งใหม่)
8. **กันล็อกตัวเอง:** Admin เปลี่ยน role/deactivate ตัวเองไม่ได้ และต้องเหลือ Admin อย่างน้อย 1 คน
9. **Admin แก้เกณฑ์ SLA** มีผลกับ ticket ใหม่เท่านั้น
