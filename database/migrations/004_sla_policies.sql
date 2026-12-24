-- 004: เกณฑ์ SLA ต่อ priority (หน่วย: นาที "เวลาทำการ" จ.–ศ. 08:30–16:30 = วันละ 480 นาที)
--   response   = ต้องมีผู้รับงาน (Assigned) ภายในเวลานี้
--   resolution = ต้องแก้เสร็จ (Resolved) ภายในเวลานี้ (ไม่นับช่วง On Hold)

create table sla_policies (
  priority            ticket_priority primary key,
  response_minutes    integer not null check (response_minutes > 0),
  resolution_minutes  integer not null check (resolution_minutes > 0),
  updated_by          uuid references users (id),
  updated_at          timestamptz not null default now(),
  check (resolution_minutes >= response_minutes)
);

insert into sla_policies (priority, response_minutes, resolution_minutes) values
  ('p1',  30,  240),   -- Critical: ตอบรับ 30 นาที, แก้เสร็จ 4 ชม.ทำการ
  ('p2',  60,  480),   -- High:     ตอบรับ 1 ชม.,   แก้เสร็จ 8 ชม.ทำการ (1 วัน)
  ('p3', 240, 1440),   -- Medium:   ตอบรับ 4 ชม.,   แก้เสร็จ 24 ชม.ทำการ (3 วัน)
  ('p4', 480, 2400);   -- Low:      ตอบรับ 8 ชม.,   แก้เสร็จ 40 ชม.ทำการ (5 วัน)

create trigger sla_policies_set_updated_at
  before update on sla_policies
  for each row execute function set_updated_at();
