-- 005: ticket แจ้งซ่อม และตัวนับเลขที่ ticket

-- ตัวนับเลขที่แยกตามปี: TKT-2026-0001, TKT-2026-0002, ... ขึ้นปีใหม่เริ่ม 0001
-- ออกเลขด้วย INSERT ... ON CONFLICT DO UPDATE ... RETURNING ซึ่ง Postgres ล็อกแถวให้
-- → สร้าง ticket พร้อมกันหลายคนก็ไม่ได้เลขซ้ำ
create table ticket_counters (
  year         integer primary key,
  last_number  integer not null
);

create table tickets (
  id                  uuid primary key default gen_random_uuid(),
  ticket_no           text not null unique,
  title               text not null check (char_length(title) <= 200),
  description         text not null,
  category_id         integer not null references categories (id),
  location_id         integer not null references locations (id),
  asset_id            integer references assets (id),

  -- ITIL: priority คำนวณจาก impact × urgency (ช่าง/Admin ปรับเองได้)
  impact              impact_urgency_level not null,
  urgency             impact_urgency_level not null,
  priority            ticket_priority not null references sla_policies (priority),

  status              ticket_status not null default 'open',
  requester_id        uuid not null references users (id),
  assignee_id         uuid references users (id),
  hold_reason         hold_reason,
  resolution_note     text,
  cancel_reason       text,
  reopen_count        integer not null default 0,

  -- SLA (ดู PLAN.md ข้อ 2.4)
  response_due_at     timestamptz not null,
  resolution_due_at   timestamptz not null,
  sla_paused_at       timestamptz,               -- เริ่มหยุดนับเมื่อไร (On Hold / Resolved)
  sla_paused_minutes  integer not null default 0, -- รวมเวลาทำการที่หยุดนับไปแล้ว

  first_assigned_at   timestamptz,
  resolved_at         timestamptz,
  closed_at           timestamptz,
  cancelled_at        timestamptz,

  -- ความพึงพอใจ (CSAT) ให้ตอนผู้แจ้งปิดงาน
  csat_score          smallint check (csat_score between 1 and 5),
  csat_comment        text,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- กฎที่ DB ช่วยกันไว้อีกชั้น (เผื่อโค้ดพลาด)
  constraint tickets_hold_reason_only_on_hold
    check ((status = 'on_hold') = (hold_reason is not null)),
  constraint tickets_open_has_no_assignee
    check (status <> 'open' or assignee_id is null),
  constraint tickets_active_work_has_assignee
    check (status not in ('assigned', 'in_progress', 'on_hold', 'resolved') or assignee_id is not null)
);

create index tickets_status_idx on tickets (status);
create index tickets_assignee_idx on tickets (assignee_id);
create index tickets_requester_idx on tickets (requester_id);
create index tickets_created_at_idx on tickets (created_at desc);
create index tickets_category_idx on tickets (category_id);
create index tickets_location_idx on tickets (location_id);
create index tickets_asset_idx on tickets (asset_id);
-- ค้นหาหัวข้อแบบ ILIKE '%คำ%' ให้เร็ว (ใช้ pg_trgm)
create index tickets_title_trgm_idx on tickets using gin (title gin_trgm_ops);

create trigger tickets_set_updated_at
  before update on tickets
  for each row execute function set_updated_at();
