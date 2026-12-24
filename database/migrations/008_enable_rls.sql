-- 008: เปิด Row Level Security (RLS) ทุกตาราง โดย "ไม่สร้าง policy"
--
-- ทำไม: Supabase เปิด REST API อัตโนมัติ (PostgREST) ให้ทุกตารางใน schema public
--       ใครมี anon key ก็ยิงอ่านข้อมูลได้ ถ้าไม่เปิด RLS
-- เปิด RLS แต่ไม่มี policy = ปฏิเสธทุกการเข้าถึงผ่าน API อัตโนมัติ
-- ส่วน backend ของเราเชื่อมด้วย user เจ้าของตาราง (postgres) ซึ่งข้าม RLS ได้ จึงทำงานปกติ

alter table departments        enable row level security;
alter table users              enable row level security;
alter table refresh_tokens     enable row level security;
alter table login_attempts     enable row level security;
alter table categories         enable row level security;
alter table locations          enable row level security;
alter table assets             enable row level security;
alter table sla_policies       enable row level security;
alter table ticket_counters    enable row level security;
alter table tickets            enable row level security;
alter table ticket_comments    enable row level security;
alter table ticket_attachments enable row level security;
alter table ticket_events      enable row level security;
alter table schema_migrations  enable row level security;
