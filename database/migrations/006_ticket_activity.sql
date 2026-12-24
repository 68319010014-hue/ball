-- 006: สิ่งที่เกิดขึ้นกับ ticket: คอมเมนต์ รูปแนบ และประวัติ (audit log)

create table ticket_comments (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references tickets (id),
  author_id   uuid not null references users (id),
  body        text not null,
  -- public = ทุกฝ่ายเห็น, internal = หมายเหตุภายใน เห็นเฉพาะช่างและ Admin
  visibility  comment_visibility not null default 'public',
  created_at  timestamptz not null default now()
);

create index ticket_comments_ticket_idx on ticket_comments (ticket_id, created_at);

-- ไฟล์จริงอยู่ใน Supabase Storage (bucket แบบ private) ตารางนี้เก็บแค่ข้อมูลอ้างอิง
create table ticket_attachments (
  id            uuid primary key default gen_random_uuid(),
  ticket_id     uuid not null references tickets (id),
  uploaded_by   uuid not null references users (id),
  storage_path  text not null unique,
  file_name     text not null,
  mime_type     text not null,
  size_bytes    integer not null check (size_bytes > 0),
  created_at    timestamptz not null default now()
);

create index ticket_attachments_ticket_idx on ticket_attachments (ticket_id);

-- audit log: เพิ่มได้อย่างเดียว แก้/ลบไม่ได้ (บังคับด้วย trigger ใน 007)
create table ticket_events (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references tickets (id),
  actor_id    uuid references users (id),   -- null = ระบบทำเอง (เช่น cron ปิดงานอัตโนมัติ)
  event_type  ticket_event_type not null,
  from_value  text,
  to_value    text,
  note        text,
  created_at  timestamptz not null default now()
);

create index ticket_events_ticket_idx on ticket_events (ticket_id, created_at);
