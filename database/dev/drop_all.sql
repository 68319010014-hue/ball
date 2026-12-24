-- ⚠️ ล้างทุกอย่างที่ migration สร้างไว้ (ตาราง ข้อมูล enum ฟังก์ชัน) ให้ DB กลับเป็นว่าง
-- ใช้กับ DB สำหรับพัฒนา/สาธิตเท่านั้น — ห้ามรันกับ production ข้อมูลจะหายถาวร
--
-- วิธีใช้ (เลือกอย่างใดอย่างหนึ่ง):
--   1) Supabase > SQL Editor > วางทั้งไฟล์ > Run
--   2) terminal: cd backend แล้ว npm run db:drop
--
-- หลังล้างแล้ว สร้างใหม่ได้ด้วย npm run db:migrate
-- หรือวางไฟล์ใน database/migrations ทีละไฟล์ตามลำดับเลขใน SQL Editor

-- ลบตาราง (cascade = ลบ index, trigger, foreign key ที่ผูกอยู่ไปด้วย)
drop table if exists
  ticket_events,
  ticket_attachments,
  ticket_comments,
  tickets,
  ticket_counters,
  sla_policies,
  assets,
  locations,
  categories,
  login_attempts,
  refresh_tokens,
  users,
  departments,
  schema_migrations
cascade;

-- ลบฟังก์ชัน
drop function if exists set_updated_at() cascade;
drop function if exists prevent_audit_log_change() cascade;

-- ลบ enum
drop type if exists
  ticket_event_type,
  asset_status,
  comment_visibility,
  hold_reason,
  ticket_priority,
  impact_urgency_level,
  ticket_status,
  user_role
cascade;

-- ลบ extension
drop extension if exists pg_trgm;
