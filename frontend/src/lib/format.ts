import type { HoldReason, Level, Priority, SlaStatus, Status, TicketAction } from '@/types/api';

/** แสดงเวลาเป็นเวลาไทยเสมอ (backend เก็บ UTC) */
const TZ = 'Asia/Bangkok';
const dateTime = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: TZ,
  dateStyle: 'medium',
  timeStyle: 'short',
});
const dateOnly = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: TZ,
  dateStyle: 'medium',
});

export const formatDateTime = (iso: string | null | undefined) =>
  iso ? dateTime.format(new Date(iso)) : '—';
export const formatDate = (iso: string | null | undefined) =>
  iso ? dateOnly.format(new Date(iso)) : '—';

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} นาที`;
  const h = minutes / 60;
  return h % 1 === 0 ? `${h} ชม.` : `${h.toFixed(1)} ชม.`;
}

export const STATUS_LABEL: Record<Status, string> = {
  open: 'รอรับงาน',
  assigned: 'มอบหมายแล้ว',
  in_progress: 'กำลังดำเนินการ',
  on_hold: 'พักงาน',
  resolved: 'แก้ไขแล้ว',
  closed: 'ปิดงานแล้ว',
  cancelled: 'ยกเลิก',
};
export const STATUS_BADGE: Record<Status, string> = {
  open: 'badge-info',
  assigned: 'badge-secondary',
  in_progress: 'badge-warning',
  on_hold: 'badge-accent',
  resolved: 'badge-success',
  closed: 'badge-neutral',
  cancelled: 'badge-error badge-outline',
};
export const STATUS_COLOR: Record<Status, string> = {
  open: '#0ea5e9',
  assigned: '#a855f7',
  in_progress: '#f59e0b',
  on_hold: '#14b8a6',
  resolved: '#22c55e',
  closed: '#64748b',
  cancelled: '#ef4444',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  p1: 'P1 วิกฤต',
  p2: 'P2 สูง',
  p3: 'P3 ปานกลาง',
  p4: 'P4 ต่ำ',
};
export const PRIORITY_BADGE: Record<Priority, string> = {
  p1: 'badge-error',
  p2: 'badge-warning',
  p3: 'badge-info',
  p4: 'badge-ghost',
};
export const PRIORITY_COLOR: Record<Priority, string> = {
  p1: '#ef4444',
  p2: '#f59e0b',
  p3: '#0ea5e9',
  p4: '#94a3b8',
};

export const HOLD_REASON_LABEL: Record<HoldReason, string> = {
  waiting_parts: 'รออะไหล่',
  waiting_requester: 'รอผู้แจ้ง',
  waiting_vendor: 'รอบริษัทภายนอก',
};

export const LEVEL_LABEL: Record<Level, string> = { low: 'ต่ำ', medium: 'ปานกลาง', high: 'สูง' };

export const IMPACT_HELP: Record<Level, string> = {
  low: 'เฉพาะฉันคนเดียว',
  medium: 'ทั้งห้อง / ทั้งแผนก',
  high: 'ทั้งอาคาร / หลายแผนก',
};
export const URGENCY_HELP: Record<Level, string> = {
  low: 'รอได้',
  medium: 'ทำงานได้แต่ติดขัด',
  high: 'งานหยุดชะงัก',
};

/** ตารางเดียวกับ backend (domain/priority.ts) — ใช้แสดง priority ทันทีตอนกรอกฟอร์ม */
const MATRIX: Record<Level, Record<Level, Priority>> = {
  high: { high: 'p1', medium: 'p2', low: 'p3' },
  medium: { high: 'p2', medium: 'p3', low: 'p4' },
  low: { high: 'p3', medium: 'p4', low: 'p4' },
};
export const previewPriority = (impact: Level, urgency: Level): Priority => MATRIX[impact][urgency];

export const SLA_LABEL: Record<SlaStatus, { text: string; badge: string }> = {
  pending: { text: 'ตามกำหนด', badge: 'badge-success badge-soft' },
  at_risk: { text: 'ใกล้เกินกำหนด', badge: 'badge-warning' },
  breached: { text: 'เกินกำหนด', badge: 'badge-error' },
  met: { text: 'ทันกำหนด', badge: 'badge-success badge-soft' },
  missed: { text: 'ไม่ทันกำหนด', badge: 'badge-error badge-soft' },
  paused: { text: 'หยุดนับ', badge: 'badge-ghost' },
  not_applicable: { text: '—', badge: 'badge-ghost' },
};

export const ACTION_LABEL: Record<TicketAction, string> = {
  claim: 'รับงาน',
  release: 'คืนงานเข้าคิว',
  assign: 'มอบหมาย',
  start: 'เริ่มทำงาน',
  hold: 'พักงาน',
  resume: 'ทำต่อ',
  resolve: 'แก้ไขเสร็จ',
  close: 'ปิดงาน',
  reopen: 'เปิดงานใหม่',
  cancel: 'ยกเลิกงาน',
};
