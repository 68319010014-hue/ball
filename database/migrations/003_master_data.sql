-- 003: ข้อมูลหลัก (master data) ที่ Admin จัดการ: หมวดหมู่ สถานที่ ทะเบียนครุภัณฑ์
-- ข้อมูลที่ถูกอ้างอิงแล้วจะ "ปิดการใช้งาน" (is_active / status) แทนการลบ เพื่อรักษาประวัติ

create table categories (
  id           integer generated always as identity primary key,
  name         text not null unique,
  description  text,
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- หมวดหมู่ตั้งต้นของระบบ (ตามบรีฟ) — ใส่ใน migration เพราะระบบจริงต้องมีเสมอ ไม่ใช่แค่ข้อมูล demo
insert into categories (name, description, sort_order) values
  ('Computer',  'Desktop PCs, laptops, monitors, keyboards and mice', 1),
  ('Printer',   'Printers, scanners and copiers', 2),
  ('Network',   'Internet, Wi-Fi, LAN cables and network devices', 3),
  ('Projector', 'Projectors, screens and classroom AV equipment', 4),
  ('Software',  'Operating systems, applications and licenses', 5),
  ('Other',     'Anything that does not fit the categories above', 6);

create table locations (
  id          integer generated always as identity primary key,
  building    text not null,
  floor       smallint,
  room        text not null,
  name        text not null,          -- ชื่อที่คนเรียก เช่น "ห้องปฏิบัติการคอมพิวเตอร์ 2"
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (building, room)
);

create table assets (
  id             integer generated always as identity primary key,
  asset_tag      text not null unique,   -- รหัสครุภัณฑ์
  name           text not null,          -- เช่น "Desktop PC", "Laser Printer"
  category_id    integer not null references categories (id),
  brand          text,
  model          text,
  serial_number  text,
  location_id    integer references locations (id),
  status         asset_status not null default 'active',
  purchased_at   date,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index assets_location_idx on assets (location_id);
create index assets_category_idx on assets (category_id);

create trigger assets_set_updated_at
  before update on assets
  for each row execute function set_updated_at();
