import { BANGKOK_OFFSET_MINUTES } from './business-hours.js';

/** ปี ค.ศ. ตามเวลาไทย (เลขที่ ticket เริ่มนับใหม่ทุกปีตามเวลาไทย ไม่ใช่ UTC) */
export function bangkokYear(date: Date): number {
  return new Date(date.getTime() + BANGKOK_OFFSET_MINUTES * 60_000).getUTCFullYear();
}

/** TKT-2026-0001 (เกิน 9999 ใบ/ปี จะยาวขึ้นเองโดยไม่ตัดเลข) */
export function formatTicketNo(year: number, sequence: number): string {
  return `TKT-${year}-${String(sequence).padStart(4, '0')}`;
}
