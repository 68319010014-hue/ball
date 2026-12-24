-- 001: extension, enum และฟังก์ชันกลางที่ตารางอื่นใช้ร่วมกัน

-- pg_trgm: ทำ index สำหรับค้นหาข้อความแบบ "มีคำนี้อยู่ตรงไหนก็ได้" (ILIKE '%คำ%') ให้เร็ว
create extension if not exists pg_trgm;

-- ---------- Enum: ค่าที่เป็นไปได้มีจำกัด ให้ DB บังคับเอง ----------
create type user_role as enum ('user', 'technician', 'admin');

create type ticket_status as enum (
  'open', 'assigned', 'in_progress', 'on_hold', 'resolved', 'closed', 'cancelled'
);

-- ใช้กับทั้ง impact (กระทบกว้างแค่ไหน) และ urgency (เร่งแค่ไหน)
create type impact_urgency_level as enum ('low', 'medium', 'high');

-- p1 = Critical, p2 = High, p3 = Medium, p4 = Low
create type ticket_priority as enum ('p1', 'p2', 'p3', 'p4');

create type hold_reason as enum ('waiting_parts', 'waiting_requester', 'waiting_vendor');

create type comment_visibility as enum ('public', 'internal');

create type asset_status as enum ('active', 'retired');

create type ticket_event_type as enum (
  'created',          -- สร้าง ticket
  'updated',          -- ผู้แจ้งแก้ไขข้อมูล
  'status_changed',   -- เปลี่ยนสถานะ
  'assigned',         -- มีผู้รับผิดชอบ / เปลี่ยนผู้รับผิดชอบ
  'unassigned',       -- คืนงานกลับคิว
  'priority_changed', -- ปรับ priority
  'attachment_added'  -- แนบรูป
);

-- ---------- ฟังก์ชันกลาง: อัปเดต updated_at อัตโนมัติทุกครั้งที่แก้แถว ----------
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
