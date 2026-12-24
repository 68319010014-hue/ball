-- 007: ทำให้ audit log (ticket_events) แก้ไข/ลบไม่ได้
-- แม้โค้ดฝั่ง backend จะพลาดหรือมีคนเข้า DB ตรง ๆ ก็เปลี่ยนประวัติย้อนหลังไม่ได้

create or replace function prevent_audit_log_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ticket_events is append-only: % is not allowed', tg_op;
end;
$$;

create trigger ticket_events_append_only
  before update or delete on ticket_events
  for each row execute function prevent_audit_log_change();
