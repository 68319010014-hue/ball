# it-repair-ticketing — บรีฟโครงการ

> ไฟล์นี้สรุปข้อตกลงทั้งหมดจากการบรีฟงาน (2026-12-22, ปรับรอบ 2 วันเดียวกัน: เพิ่ม DaisyUI, ตอบประเด็นที่ไม่ชัด, ยกระดับเป็นแบบงานจริง) อ่านไฟล์นี้ก่อนเริ่มทำงานทุกครั้ง
> ห้ามเปลี่ยนข้อตกลงในไฟล์นี้เองโดยไม่ถามผู้ใช้

## สถานะปัจจุบัน
- [x] บรีฟความต้องการเสร็จแล้ว
- [x] ผู้ใช้เปลี่ยนชื่อโฟลเดอร์ `C:\TicketingSystem` เป็น `C:\it-repair-ticketing` (ผู้ใช้ทำเอง)
- [x] ตรวจความต้องการที่ไม่ชัด และตกลงยกระดับเป็นแบบงานจริง (บันทึกในไฟล์นี้แล้ว)
- [x] ผู้ใช้ยืนยันค่า SLA, นิยาม Impact/Urgency และกติกานาฬิกา SLA ในข้อ 3.2–3.3
- [x] ส่งแผนโครงไฟล์ละเอียดแล้ว → [PLAN.md](PLAN.md)
- [x] ผู้ใช้อนุมัติ PLAN.md ทั้งหมด (รวมข้อ 10) และพิมพ์ "เริ่มได้" แล้ว
- [x] `git init` (branch `main`, ไม่ push ไปไหน จนกว่าผู้ใช้จะพร้อม)
- [ ] เขียนโค้ดตามลำดับใน PLAN.md ข้อ 9 — ความคืบหน้า:
  - [x] ช่วง 0: โครงโปรเจค, TypeScript, ESLint, Prettier (Node 24, Express 5, Zod 4, TS 6, React 19, Vite 8, Tailwind 4, DaisyUI 5)
  - [x] ช่วง 1 เสร็จ (ผู้ใช้ migrate project ใหม่ ref `trkkblytgiwfcxqfgcki` เองสำเร็จ เห็น 14 ตาราง และ push ขึ้น GitHub private repo `teerapatsrihera-design/it-repair-ticketing` แล้ว): **ผู้ใช้เลือกทำใหม่เองทีละขั้น (ทางเลือก B):** ลบ project `it-repair-dev` เดิม (ref `sprfkkcvoiqabbcrtbhy`) → สร้าง project ใหม่ → กรอก .env เองทั้งหมด → รัน `npm run db:migrate` เอง; Claude ให้ทีละ 1 ขั้นแล้วรอผล (โค้ด migration/migrator/drop เขียนและทดสอบแล้ว ไม่ต้องแก้)
    - เดิม: project แรกเคย migrate สำเร็จ (14 ตาราง RLS on) — ยืนยันว่าโค้ดใช้ได้กับ Supabase จริง
    - ⚠️ ค้าง: `SUPABASE_SERVICE_ROLE_KEY` ใน .env ผู้ใช้ใส่ publishable key ผิด ต้องเป็น `sb_secret_...` (จำเป็นตั้งแต่ช่วง 7)
    - เพิ่ม `database/dev/drop_all.sql` + `npm run db:drop` (ถามยืนยัน) ให้ผู้ใช้ล้าง DB แล้ว migrate เองตั้งแต่ศูนย์เพื่อสาธิตให้นักเรียนดู (ผู้ใช้กำลังทำเอง)
    - เสร็จ: ผู้ใช้ commit + สร้าง repo GitHub (private) + push เองแล้ว
    - คู่มือบท 4: สาธิต 2 ทาง (วาง SQL ทีละไฟล์ใน SQL Editor ให้เห็นภาพ vs `npm run db:migrate`) และอธิบายว่าทำไมห้ามผสมกัน (schema_migrations ไม่ถูกจด → migrate ซ้ำแล้ว error)
  - [x] ซ้อม deploy ขึ้น Vercel แล้ว (ผู้ใช้ทำเอง): 2 project `it-repair-ticketing-api` (Root `backend`, preset Express, region sin1) และ `it-repair-ticketing-web` (Root `frontend`, Vite); frontend ขึ้นหน้า placeholder ได้
    - บทเรียนสำหรับคู่มือบท 10: (1) preset Express ของ Vercel ต้องการ `export default` ตัว app ใน `src/app.ts` และไม่ใช้ `api/index.ts`/rewrite `/api` (2) Hobby plan บล็อก deploy ถ้าอีเมลผู้เขียน commit ไม่ตรงกับบัญชี GitHub → ตั้ง `git config user.email` ให้ตรง (3) Vercel GitHub App เลือก Only select repositories (4) Production/Preview แยก DATABASE_URL เมื่อมี project production
    - ค้าง: ตั้ง rewrite `/api/*` ใน `frontend/vercel.json` ไปหา backend เมื่อ frontend เริ่มเรียก API; ใส่ env อื่น (JWT_SECRET, CRON_SECRET, SUPABASE_*) ใน Vercel เมื่อโค้ดช่วงนั้นเริ่มใช้
  - [x] ช่วง 2–10: โค้ด backend + frontend เขียนครบ (typecheck/lint/build ผ่าน; backend test 124 ผ่านบน PGlite) — รอผู้ใช้รันตรวจกับ Supabase จริง และใส่ env บน Vercel
  - [ ] ช่วง 3–11
- [ ] เขียนคู่มือ HTML (หลังโค้ดเสร็จ)

## วิธีทำงานกับผู้ใช้
- ผู้ใช้สื่อสารภาษาไทย ตอบเป็นภาษาไทย
- ผู้ใช้ชอบบรีฟ/วางแผนให้ชัดก่อนลงมือ: เสนอแผนและรอการยืนยันก่อนทำงานชิ้นใหญ่
- ผู้ใช้มีแค่บัญชี GitHub ยังไม่เคยใช้ Vercel และ Supabase
- Claude เขียนโค้ดและคู่มือ ส่วนการสมัครบัญชีและกด deploy ผู้ใช้ทำเอง (Claude แนะนำทีละขั้น)
- **ผู้ใช้ต้องเข้าใจและทำเป็นทุกขั้นเพื่อเอาไปสอน:** ทุกขั้นตั้งค่า/คำสั่ง ให้อธิบายว่า "คืออะไร ได้มาจากไหน ทำไมต้องมี"
- **ให้ผู้ใช้รันคำสั่งหลักเอง** ใน terminal ของ VS Code (npm install, db:migrate, db:seed, dev, test, git commit ฯลฯ): Claude บอกคำสั่ง, รันที่โฟลเดอร์ไหน, ผลที่ควรเห็น แล้วให้ผู้ใช้ส่งผลกลับมา; Claude รันเองได้เฉพาะการตรวจระหว่างเขียนโค้ด (typecheck/lint/test) และต้องบอกทุกครั้ง

## 1. บริบทและเป้าหมาย
- ระบบตัวอย่างให้เพื่อนของผู้ใช้ใช้สอนวิชา **Node.js ระดับ ปวช.** (นักเรียนมีโปรเจคของตัวเองแล้ว งานนี้เป็นตัวอย่างอ้างอิง ครูเลือกบางส่วนไปสอนได้ ไม่ต้องสอนทั้งระบบ)
- **ระบบแจ้งซ่อมอุปกรณ์ IT** เน้น business logic สมจริง ระดับที่ **present ขายได้**
- **หลักการออกแบบ: เสมือนงานจริงตามแนวปฏิบัติสากล** (อ้างอิงแนวคิด ITSM/ITIL แบบ ServiceNow, Jira Service Management) ให้นักเรียนเห็นงานระดับมืออาชีพ แต่โค้ดต้องอ่านตามง่ายและคู่มืออธิบาย "ทำไม" ทุกจุด
- ใช้เครื่องมือทันสมัย ตอบโจทย์ตลาดแรงงาน
- องค์กรใน demo: **วิทยาลัยอาชีวศึกษาสมมติ** (ตั้งชื่อใหม่ ห้ามใช้ชื่อสถานศึกษาจริง)
- ชื่อโปรเจค/repo: `it-repair-ticketing`

## 2. ผู้ใช้และสิทธิ์
| Role | ทำได้ |
|---|---|
| **User** (ผู้แจ้ง) | สมัครเองได้ (สมัครแล้วเป็น User เสมอ), สร้าง ticket, ดูและคอมเมนต์เฉพาะของตัวเอง (ไม่เห็นหมายเหตุภายใน), แก้ไข ticket ได้เฉพาะตอน Open, ยกเลิกได้เฉพาะตอน Open (ก่อนมีคนรับงาน), แนบรูปเพิ่มได้จนกว่างานจะปิด, หลัง Resolved: ปิดงาน (พร้อมให้คะแนนความพึงพอใจ) หรือเปิดใหม่ (reopen) |
| **Technician** (ช่าง) | ดูคิวที่ยังไม่มีเจ้าของและงานของตัวเอง, รับงานที่ยังไม่มีเจ้าของ, คืนงานกลับคิว (เฉพาะตอน Assigned), เปลี่ยนสถานะได้เฉพาะงานตัวเอง (In Progress / On Hold / Resolved), ปรับ priority พร้อมเหตุผล, คอมเมนต์และหมายเหตุภายใน, ดูทะเบียนครุภัณฑ์และประวัติซ่อม |
| **Admin** | ดูทั้งหมด, มอบหมาย/มอบหมายใหม่ได้ทุกเมื่อก่อน Resolved, ยกเลิกงานได้ก่อน Resolved, ทำได้ทุกขั้นที่ state machine อนุญาต, เปลี่ยน role, ปิดการใช้งานผู้ใช้ (deactivate), รีเซ็ตรหัสผ่านให้ผู้ใช้, จัดการหมวดหมู่ / สถานที่ / ทะเบียนครุภัณฑ์, dashboard สรุป |

- Admin คนแรกมาจาก seed
- **ไม่มีการลบผู้ใช้** (เก็บประวัติไว้) มีแค่ deactivate; ผู้ใช้ที่ถูก deactivate ล็อกอินไม่ได้
- ช่างที่ยังมีงานค้าง (Assigned / In Progress / On Hold) ถูก deactivate หรือเปลี่ยน role ไม่ได้ ต้องย้ายงานให้คนอื่นก่อน

## 3. Business logic

### 3.1 สถานะและ state machine
สถานะ: `Open`, `Assigned`, `In Progress`, `On Hold`, `Resolved`, `Closed`, `Cancelled` บังคับด้วย state machine ห้ามข้ามขั้น (เช่น Open → Closed ไม่ได้)

| จาก | ไป | ใครทำได้ | เงื่อนไข |
|---|---|---|---|
| Open | Assigned | ช่าง (รับเอง), Admin (มอบหมาย) | กันชนกัน: ช่าง 2 คนกดรับพร้อมกัน ได้คนเดียว |
| Open | Cancelled | เจ้าของ ticket, Admin | ต้องใส่เหตุผล |
| Assigned | In Progress | ช่างเจ้าของงาน, Admin | |
| Assigned | Open | ช่างเจ้าของงาน (คืนงาน), Admin | |
| In Progress | On Hold | ช่างเจ้าของงาน, Admin | ต้องเลือกเหตุผล: รออะไหล่ / รอผู้แจ้ง / รอบริษัทภายนอก |
| On Hold | In Progress | ช่างเจ้าของงาน, Admin | |
| In Progress | Resolved | ช่างเจ้าของงาน, Admin | ต้องใส่วิธีแก้ไข (resolution note) |
| Resolved | Closed | เจ้าของ ticket, Admin, ระบบ (ปิดอัตโนมัติ) | เจ้าของให้คะแนนความพึงพอใจได้ตอนปิด |
| Resolved | In Progress | เจ้าของ ticket (reopen) | กลับไปหาช่างคนเดิม, นับจำนวนครั้งที่ reopen |
| Assigned / In Progress / On Hold | Cancelled | Admin | ต้องใส่เหตุผล |

- มอบหมายใหม่ (เปลี่ยนช่าง) ไม่ใช่การเปลี่ยนสถานะ แต่บันทึกใน audit log
- `Closed` และ `Cancelled` เป็นสถานะสุดท้าย

### 3.2 Priority แบบ ITIL (Impact × Urgency)
ผู้แจ้งตอบ 2 คำถาม ระบบคำนวณ priority จากตาราง; ช่าง/Admin ปรับได้พร้อมเหตุผล (บันทึก audit log)
- **Impact** (กระทบกว้างแค่ไหน): Low = คนเดียว, Medium = ทั้งห้อง/แผนก, High = ทั้งอาคาร/หลายแผนก
- **Urgency** (เร่งแค่ไหน): Low = รอได้, Medium = ทำงานได้แต่ติดขัด, High = งานหยุด

| Impact \ Urgency | High | Medium | Low |
|---|---|---|---|
| **High** | P1 Critical | P2 High | P3 Medium |
| **Medium** | P2 High | P3 Medium | P4 Low |
| **Low** | P3 Medium | P4 Low | P4 Low |

### 3.3 SLA
- วัด 2 ตัว: **Response** (สร้าง → ถึง Assigned ครั้งแรก) และ **Resolution** (สร้าง → Resolved)
- นับเฉพาะ **เวลาทำการ จ.–ศ. 08:30–16:30 (Asia/Bangkok)**; ยังไม่รองรับวันหยุดนักขัตฤกษ์
- นาฬิกา Resolution **หยุดนับ** ระหว่าง On Hold และระหว่าง Resolved (กรณี reopen นับต่อจากเดิม)
- ค่าเริ่มต้น (เก็บในตาราง `sla_policies` แก้ได้):

| Priority | Response | Resolution |
|---|---|---|
| P1 Critical | 30 นาที | 4 ชม.ทำการ |
| P2 High | 1 ชม. | 8 ชม.ทำการ (1 วัน) |
| P3 Medium | 4 ชม. | 24 ชม.ทำการ (3 วัน) |
| P4 Low | 8 ชม. | 40 ชม.ทำการ (5 วัน) |

- แสดงว่างานใดใกล้เกินหรือเกินกำหนด; dashboard แสดง % ที่ทันตาม SLA

### 3.4 ข้อมูล ticket
- เลขที่อ่านง่าย `TKT-2026-0001`: ปี ค.ศ. ตามเวลาไทย, เริ่มนับใหม่ทุกปี, ออกเลขแบบไม่ซ้ำแม้สร้างพร้อมกัน
- ฟิลด์: หัวข้อ, รายละเอียด, หมวดหมู่, สถานที่ (เลือกจากตารางสถานที่), ครุภัณฑ์ (เลือกจากทะเบียน, ไม่บังคับ), Impact, Urgency, Priority, รูปแนบ
- คอมเมนต์ 2 แบบ: **คอมเมนต์** (ทุกฝ่ายที่เกี่ยวข้องเห็น) และ **หมายเหตุภายใน** (เห็นเฉพาะช่างและ Admin)
- **Audit log** (แก้ไขไม่ได้): บันทึกการเปลี่ยนสถานะ, ผู้รับผิดชอบ, priority พร้อมผู้ทำ เวลา และเหตุผล

### 3.5 รูปแนบ
- ไม่เกิน 5 รูปต่อ ticket, รูปละไม่เกิน 5 MB, jpg/png/webp
- แนบตอนสร้างและเพิ่มภายหลังได้จนกว่างานจะปิด; ไม่แนบในคอมเมนต์

### 3.6 ความพึงพอใจ (CSAT) และการปิดงาน
- เจ้าของให้คะแนน 1–5 พร้อมความเห็น (ไม่บังคับ) ตอนปิดงาน
- **ปิดอัตโนมัติ:** Resolved ครบ 7 วันโดยผู้แจ้งไม่ตอบ → Closed ด้วย Vercel Cron วันละครั้ง (endpoint ป้องกันด้วย `CRON_SECRET`)

### 3.7 ข้อมูลหลัก (master data) ที่ Admin จัดการ
- **หมวดหมู่:** seed Computer, Printer, Network, Projector, Software, Other; ที่ถูกใช้แล้วลบไม่ได้ ใช้ปิดการใช้งานแทน
- **สถานที่:** อาคาร / ชั้น / ห้อง
- **ทะเบียนครุภัณฑ์:** รหัสครุภัณฑ์, หมวดหมู่, ยี่ห้อ/รุ่น, serial, สถานที่, สถานะ (Active / Retired); หน้าครุภัณฑ์แสดงประวัติซ่อมทั้งหมดของเครื่องนั้น
- ข้อมูลที่ถูกอ้างอิงแล้วใช้ปิดการใช้งานแทนการลบ

### 3.8 ค้นหา กรอง แบ่งหน้า
- ทำที่ backend ทั้งหมด (ค้นหาข้อความ, กรองตามสถานะ / หมวดหมู่ / priority / ช่าง / สถานที่ / เกิน SLA, เรียงลำดับ, แบ่งหน้า)

### 3.9 Dashboard ของ Admin
จำนวนตามสถานะ / หมวดหมู่ / priority, งานที่เกิน SLA, % ทันตาม SLA, เวลาเฉลี่ยในการแก้, ภาระงานของช่างแต่ละคน, แนวโน้ม 30 วัน, คะแนนความพึงพอใจเฉลี่ย, ครุภัณฑ์ที่ซ่อมบ่อย

### 3.10 ยังไม่ทำ
- แจ้งเตือนทางอีเมล (จึงไม่มีลืมรหัสผ่านทางอีเมล ใช้ Admin รีเซ็ตให้แทน)
- วันหยุดนักขัตฤกษ์ในการคำนวณ SLA
- การแจ้งเตือนในแอป

## 4. สถาปัตยกรรมและเครื่องมือ
แยก Frontend / Backend / DB / Storage แบบมาตรฐาน backend เป็น REST API (JSON)

| ส่วน | เครื่องมือ |
|---|---|
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS 4 |
| UI Component | **DaisyUI 5** (plugin ของ Tailwind; เลือกแทน shadcn/ui เพราะใช้ในการแข่งทักษะ อาชีวะ, การแข่งไม่กำหนดเวอร์ชัน จึงใช้ล่าสุด) + Recharts (กราฟ dashboard), lucide-react (ไอคอน), react-hook-form + Zod (ฟอร์ม) |
| Backend | Node.js LTS + Express + TypeScript, Zod (validation), OpenAPI/Swagger, pino (log) |
| DB | Supabase Postgres ผ่าน `pg` ตรง ๆ + ไฟล์ migration SQL (**ไม่ใช้ ORM**) รันด้วย script ที่เขียนเอง (บันทึกไฟล์ที่รันแล้วในตาราง) |
| Storage | Supabase Storage, bucket แบบ private, ดูรูปผ่าน signed URL |
| Test | Vitest + Supertest |
| CI | GitHub Actions: typecheck + lint + test ทุกครั้งที่ push (ใช้ Postgres service ของ GitHub) |
| โครงสร้าง | Monorepo โฟลเดอร์ธรรมดา: `backend/`, `frontend/`, `database/` (ไม่ใช้ Turborepo/Nx) |
| Docker | **ไม่ใช้** (ในเครื่องผู้ใช้) |

Backend แบ่งชั้น routes / controllers / services / middleware ให้อ่านตามและสอนได้

แนวทาง DaisyUI: ใช้ class ของ DaisyUI ตรง ๆ, ห่อเป็น component React ของเราเองเมื่อต้องมี logic (เช่น `StatusBadge`, `ConfirmDialog`, toast), dialog ใช้ `<dialog>` ของ HTML, ตารางใช้ class `table`; หน้าเว็บ responsive และสลับธีมสว่าง/มืดได้

### 4.1 แนวปฏิบัติสากลที่ใช้ทั้งโปรเจค
- **โค้ด:** TypeScript strict, ESLint + Prettier, `.editorconfig`, commit แบบ Conventional Commits
- **API:** prefix `/api/v1`, error รูปแบบ RFC 9457 (Problem Details), รูปแบบแบ่งหน้าเหมือนกันทุก endpoint, HTTP status code ถูกความหมาย, health check `/api/v1/health`, Swagger ที่ `/api/docs`
- **ความปลอดภัย:** helmet, CORS, rate limit การล็อกอิน, นโยบายรหัสผ่าน, refresh token rotation (เก็บแบบ hash ใน DB)
- **ข้อมูล:** เก็บเวลาเป็น UTC (`timestamptz`) แสดงผลเป็นเวลาไทย
- **Concurrency:** การรับงานและการออกเลข ticket ปลอดภัยเมื่อทำพร้อมกัน
- **การดูแลระบบ:** log แบบมีโครงสร้าง (pino) + request id, แยก environment dev / production

## 5. ขอบเขตการใช้ Supabase
- **ใช้:** Postgres และ Storage เท่านั้น
- **ไม่ใช้:** Supabase Auth, auto REST API (PostgREST), Edge Functions, Realtime
- เปิด RLS ทุกตารางโดยไม่สร้าง policy เพื่อกันการเข้าถึงผ่าน API อัตโนมัติของ Supabase; backend เชื่อมด้วยสิทธิ์ที่ข้าม RLS ได้
- `service_role` key อยู่ฝั่ง backend เท่านั้น ห้ามหลุดไป frontend
- ใช้ 2 project (แพ็กฟรี): `dev` (พัฒนาและทดสอบ) และ `production`
- ตอนสร้าง project: **ปิด Enable Data API** (ไม่ได้ใช้ PostgREST), ไม่ติ๊ก auto-grant / auto-RLS (migration 008 เปิด RLS เอง), ไม่ Connect GitHub (ใช้ migration ของเราเอง), Region: Singapore — ใส่ขั้นตอนนี้ในคู่มือบท 10 ด้วย

## 6. Auth (เขียนเอง, แบบ B)
- ล็อกอินด้วยอีเมล, bcrypt hash รหัสผ่าน + JWT
- access token อายุ 15 นาที + refresh token อายุ 7 วัน เก็บใน **httpOnly cookie** (ไม่ใช้ localStorage), เปลี่ยน refresh token ใหม่ทุกครั้งที่ใช้
- logout, เปลี่ยนรหัสผ่านตัวเองได้, ลืมรหัสผ่านให้ Admin รีเซ็ต
- ข้อมูลผู้ใช้: ชื่อ, อีเมล, เบอร์โทร, แผนก
- middleware ตรวจการล็อกอินและ role
- frontend rewrite `/api/*` ไปหา backend ให้เบราว์เซอร์มองเป็นโดเมนเดียวกัน (เลี่ยงปัญหา cookie ข้ามโดเมน)

## 7. การทดสอบ
- **Unit test** (ไม่ใช้ DB): state machine, คำนวณ priority, คำนวณ SLA เวลาทำการ, ตรวจสิทธิ์
- **Integration test** (Supertest): ยิง API จริงกับ DB `dev` แล้ว reset + seed ใหม่หลังรัน; บน CI ใช้ Postgres service ของ GitHub Actions

## 8. Deploy
- GitHub repo เดียว → Vercel 2 โปรเจค (Root Directory `backend` และ `frontend`) + Supabase
- Express ทำงานเป็น serverless function บน Vercel (ไม่เรียก `app.listen()` ตอนรันบน Vercel)
- เชื่อม DB ด้วย connection pooler ของ Supabase (ไม่ใช่ direct connection)
- อัปโหลดรูปตรงจาก frontend เข้า Supabase Storage ผ่าน signed upload URL ที่ backend ออกให้ (เลี่ยงขีดจำกัดขนาด request ~4.5 MB ของ Vercel)
- Vercel Cron วันละครั้งสำหรับปิดงานอัตโนมัติ
- ตั้ง region ของ Vercel Function เป็น Singapore (`sin1`) ให้อยู่ใกล้ DB (ค่าเริ่มต้นของ Vercel อยู่สหรัฐฯ ทำให้ทุก query ช้า)
- SPA rewrite ทุก path ไป `index.html`
- `.env` อยู่ใน `.gitignore` และมี `.env.example`
- Env ฝั่ง backend: `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGIN`, `CRON_SECRET` (และอื่น ๆ ตามต้องการ)

## 9. สิ่งที่ส่งมอบ
1. โค้ดทั้งระบบ + SQL สร้างตาราง (migrations) + GitHub Actions CI
2. **Seed ระดับ demo ขายได้** (ข้อมูลภาษาไทย ของวิทยาลัยอาชีวศึกษาสมมติ): ชื่อคน แผนก อาคาร/ห้อง ครุภัณฑ์สมจริง, ticket กระจายทุกสถานะ (รวม On Hold) และหลายช่วงเวลา, มีงานเกิน SLA, งาน reopen, คอมเมนต์ หมายเหตุภายใน และประวัติ, คะแนนความพึงพอใจ, ครุภัณฑ์ที่ซ่อมซ้ำหลายครั้ง, dashboard มีตัวเลขที่เล่าเรื่องได้ (admin, ช่างหลายคน, ผู้ใช้หลายคน)
3. **คู่มือ HTML ไฟล์เดียว ภาษาไทย** (CSS/JS ในตัว, มีเมนูด้านข้าง) เขียน **หลังโค้ดเสร็จ** ให้ตรงกับโค้ดจริง อธิบายทั้ง "ทำไม" และ "ทำอย่างไร" พร้อมชี้ไฟล์จริง บทที่วางไว้:
   1. ภาพรวมระบบและสถาปัตยกรรม
   2. เตรียมเครื่องมือ (Node.js LTS, npm, Git, VS Code, บัญชี GitHub/Supabase/Vercel, ตัวเลือกเสริม DBeaver/psql, Bruno/Postman)
   3. โครงโฟลเดอร์ Monorepo
   4. ออกแบบฐานข้อมูล
   5. Backend ทีละชั้น
   6. Auth ที่เขียนเอง
   7. Business logic (state machine, ITIL priority, SLA เวลาทำการ, CSAT, ปิดงานอัตโนมัติ)
   8. Frontend (รวมหัวข้อใช้ UI component สำเร็จด้วย DaisyUI)
   9. การทดสอบ และ CI ด้วย GitHub Actions
   10. Deploy GitHub → Supabase → Vercel ทีละขั้น (รวม Vercel Cron) + ปัญหาที่พบบ่อย และ **"ถ้าโปรเจคเสร็จแล้ว จะเอาขึ้น Supabase และ Vercel ต้องทำอะไรเพิ่ม ใช้เครื่องมืออะไร"** (สำหรับนักเรียนที่มีโปรเจคของตัวเอง)
4. **UI ภาษาไทย** (ผู้ใช้สั่งเปลี่ยนจากภาษาอังกฤษ เมื่อ 2026-12-22), คู่มือและ README ภาษาไทย
5. ไม่ทำสื่อการสอนอื่น (สไลด์/ใบงาน)
