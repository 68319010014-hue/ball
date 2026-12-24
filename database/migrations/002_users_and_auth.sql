-- 002: แผนก ผู้ใช้ และข้อมูลที่ใช้ในการยืนยันตัวตน

create table departments (
  id          integer generated always as identity primary key,
  name        text not null unique,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table users (
  id                    uuid primary key default gen_random_uuid(),
  -- เก็บอีเมลเป็นตัวพิมพ์เล็กเสมอ เพื่อให้ unique ทำงานถูก (A@x.com กับ a@x.com คือคนเดียวกัน)
  email                 text not null unique check (email = lower(email)),
  password_hash         text not null,
  full_name             text not null,
  phone                 text,
  department_id         integer references departments (id),
  role                  user_role not null default 'user',
  is_active             boolean not null default true,
  must_change_password  boolean not null default false,
  last_login_at         timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index users_role_idx on users (role);
create index users_department_idx on users (department_id);

create trigger users_set_updated_at
  before update on users
  for each row execute function set_updated_at();

-- refresh token: เก็บเฉพาะค่า hash (ถ้า DB หลุด คนร้ายเอา token ไปใช้ไม่ได้)
-- family_id: token ที่ต่ออายุต่อกันมาจากการล็อกอินครั้งเดียวกันจะอยู่ family เดียวกัน
--            ถ้ามีคนเอา token ที่ถูกใช้ไปแล้วมาใช้ซ้ำ = น่าจะถูกขโมย → ยกเลิกทั้ง family
create table refresh_tokens (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users (id) on delete cascade,
  token_hash      text not null unique,
  family_id       uuid not null,
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  replaced_by_id  uuid references refresh_tokens (id),
  created_at      timestamptz not null default now()
);

create index refresh_tokens_user_idx on refresh_tokens (user_id);
create index refresh_tokens_family_idx on refresh_tokens (family_id);

-- บันทึกการล็อกอิน ใช้ทำ rate limit
-- (บน serverless แต่ละ request อาจรันคนละเครื่อง เก็บตัวนับในหน่วยความจำไม่ได้ จึงเก็บใน DB)
create table login_attempts (
  id          bigint generated always as identity primary key,
  email       text not null,
  ip          text,
  succeeded   boolean not null,
  created_at  timestamptz not null default now()
);

create index login_attempts_email_idx on login_attempts (email, created_at desc);
create index login_attempts_ip_idx on login_attempts (ip, created_at desc);
