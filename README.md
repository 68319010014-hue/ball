# it-repair-ticketing

ระบบแจ้งซ่อมอุปกรณ์ IT สำหรับวิทยาลัยอาชีวศึกษา (ตัวอย่างอ้างอิงสำหรับสอน Node.js) ออกแบบตามแนวคิด ITSM/ITIL: state machine ของ ticket, priority จาก Impact × Urgency, SLA นับเฉพาะเวลาทำการ, audit log, CSAT และ dashboard

รายละเอียดข้อตกลงทั้งหมดอยู่ใน [CLAUDE.md](CLAUDE.md) และแผนโครงไฟล์อยู่ใน [PLAN.md](PLAN.md)

## เทคโนโลยี

| ส่วน | เครื่องมือ |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS 4, DaisyUI 5, Recharts |
| Backend | Node.js 24, Express 5, TypeScript, Zod, Swagger (OpenAPI), pino |
| Database | Supabase Postgres ผ่าน `pg` + migration SQL (ไม่ใช้ ORM) |
| Storage | Supabase Storage (bucket private + signed URL) |
| Test / CI | Vitest + Supertest, GitHub Actions |
| Deploy | Vercel (2 โปรเจค) + Supabase |

## โครงโฟลเดอร์

```
backend/    REST API (routes → controllers → services → db) + domain (logic ล้วน ๆ) + tests
frontend/   เว็บ React
database/   migrations/*.sql และ dev/drop_all.sql
```

## เริ่มใช้งาน (เครื่องตัวเอง)

1. ติดตั้ง Node.js LTS แล้วรัน `npm install` ในโฟลเดอร์ `backend` และ `frontend` (โฟลเดอร์ละครั้ง)
2. คัดลอก `backend/.env.example` เป็น `backend/.env` แล้วกรอกค่า (`DATABASE_URL`, `MIGRATION_DATABASE_URL`, `JWT_SECRET` อย่างน้อย 32 ตัวอักษร ฯลฯ)
3. สร้างตาราง และใส่ข้อมูลตัวอย่าง (ที่โฟลเดอร์ `backend`)

   ```
   npm run db:migrate
   npm run db:seed
   ```

4. รัน backend: `npm run dev` ในโฟลเดอร์ `backend` (พอร์ต 3000)
   - ตรวจสุขภาพ: http://localhost:3000/api/v1/health
   - เอกสาร API: http://localhost:3000/api/docs
5. รัน frontend: `npm run dev` ในโฟลเดอร์ `frontend` แล้วเปิด http://localhost:5173
6. (ถ้าจะใช้รูปแนบ) ใส่ `SUPABASE_URL` และ `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...`) ใน `.env` แล้วรัน `npm run storage:setup`

## บัญชีสาธิต (รหัสผ่านทุกบัญชี `Demo@1234`)

| Role | อีเมล |
|---|---|
| Admin | `admin@vc-demo.example` |
| Technician | `tech1@vc-demo.example` ถึง `tech5@vc-demo.example` |
| User | `user01@vc-demo.example` ถึง `user25@vc-demo.example` |

## คำสั่งที่ใช้บ่อย (backend)

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run db:migrate` | รันไฟล์ migration ที่ยังไม่เคยรัน |
| `npm run db:seed` | ใส่ข้อมูลตัวอย่าง (ปฏิเสธถ้ามีผู้ใช้อยู่แล้ว) |
| `npm run db:reset` | ล้างข้อมูลแล้ว seed ใหม่ (พิมพ์ `reset` ยืนยัน; ใช้กับ production ไม่ได้) |
| `npm run db:drop` | ลบทุกตาราง (ถามยืนยัน) |
| `npm test` | unit + integration test |
| `npm run typecheck` / `npm run lint` | ตรวจ TypeScript / ESLint |

> **คำเตือน:** integration test ล้างข้อมูล (TRUNCATE) ในฐานข้อมูลที่ `DATABASE_URL` ชี้อยู่ ห้ามชี้ไป production และหลังรันกับ dev ให้รัน `npm run db:reset` เพื่อได้ข้อมูลสาธิตกลับมา

## Deploy

GitHub → Vercel 2 โปรเจค (Root Directory `backend` และ `frontend`) + Supabase ดูขั้นตอนละเอียดในคู่มือบท 10 ตัวแปร env ฝั่ง backend: `DATABASE_URL`, `JWT_SECRET`, `CRON_SECRET`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`
