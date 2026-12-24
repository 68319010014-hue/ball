import { query } from '../db/pool.js';

export const AUTO_CLOSE_AFTER_DAYS = 7;

/**
 * ปิดงานอัตโนมัติ: ticket ที่ Resolved ครบ 7 วันโดยผู้แจ้งไม่ตอบ → Closed (ไม่มีคะแนน CSAT)
 * ทำใน SQL คำสั่งเดียว (UPDATE + บันทึก audit log) จึงเป็น atomic และรันซ้ำปลอดภัย
 * actor_id = NULL หมายถึง "ระบบทำเอง"
 */
export async function autoCloseResolved(now = new Date()): Promise<{ closed: number }> {
  const cutoff = new Date(now.getTime() - AUTO_CLOSE_AFTER_DAYS * 24 * 60 * 60 * 1000);
  const { rowCount } = await query(
    `WITH closed AS (
       UPDATE tickets SET status = 'closed', closed_at = $1
       WHERE status = 'resolved' AND resolved_at <= $2
       RETURNING id
     )
     INSERT INTO ticket_events (ticket_id, actor_id, event_type, from_value, to_value, note)
     SELECT id, NULL, 'status_changed', 'resolved', 'closed',
            'ปิดอัตโนมัติ: Resolved ครบ ${AUTO_CLOSE_AFTER_DAYS} วันโดยผู้แจ้งไม่ตอบ' FROM closed`,
    [now, cutoff],
  );
  return { closed: rowCount ?? 0 };
}
