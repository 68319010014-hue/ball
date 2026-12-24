/**
 * เวลาทำการ: จันทร์–ศุกร์ 08:30–16:30 (เวลาไทย, UTC+7 ตลอดปี ไม่มี daylight saving)
 * ยังไม่รองรับวันหยุดนักขัตฤกษ์ (ตามข้อตกลงในบรีฟ)
 *
 * วิธีคิด: เลื่อนเวลาไป +7 ชม. แล้วอ่านด้วย getUTC* ได้ "นาฬิกาแขวนผนังเวลาไทย" โดยไม่ต้องพึ่ง timezone ของเครื่อง
 * (เครื่องนักเรียน / Vercel / CI ตั้ง timezone ต่างกัน ผลต้องเหมือนกันเสมอ)
 */
export const BANGKOK_OFFSET_MINUTES = 7 * 60;
export const WORK_START_MINUTE = 8 * 60 + 30; // 08:30
export const WORK_END_MINUTE = 16 * 60 + 30; // 16:30
export const WORK_MINUTES_PER_DAY = WORK_END_MINUTE - WORK_START_MINUTE; // 480

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

/** เวลาไทย → ตัวเลข ms ที่ "อ่านเป็นเวลาไทย" ด้วย UTC */
const toLocalMs = (d: Date) => d.getTime() + BANGKOK_OFFSET_MINUTES * MS_PER_MINUTE;
const fromLocalMs = (ms: number) => new Date(ms - BANGKOK_OFFSET_MINUTES * MS_PER_MINUTE);

/** 0 = วันอาทิตย์ ... 6 = วันเสาร์ (ตามเวลาไทย) */
const dayOfWeek = (localMs: number) => new Date(localMs).getUTCDay();
const isWeekday = (localMs: number) => {
  const dow = dayOfWeek(localMs);
  return dow >= 1 && dow <= 5;
};
/** เที่ยงคืนของวันนั้น (เวลาไทย) */
const startOfLocalDay = (localMs: number) => Math.floor(localMs / MS_PER_DAY) * MS_PER_DAY;

/** ถ้าอยู่นอกเวลาทำการ ให้เลื่อนไปเป็น "ช่วงเปิดทำการถัดไป" ถ้าอยู่ในเวลาทำการ คืนค่าเดิม */
function nextWorkingMoment(localMs: number): number {
  let dayStart = startOfLocalDay(localMs);
  let minuteOfDay = (localMs - dayStart) / MS_PER_MINUTE;

  if (isWeekday(dayStart) && minuteOfDay >= WORK_START_MINUTE && minuteOfDay < WORK_END_MINUTE) {
    return localMs;
  }
  if (isWeekday(dayStart) && minuteOfDay < WORK_START_MINUTE) {
    return dayStart + WORK_START_MINUTE * MS_PER_MINUTE;
  }
  // หลังเลิกงาน หรือวันหยุด → เช้าวันทำการถัดไป
  do {
    dayStart += MS_PER_DAY;
  } while (!isWeekday(dayStart));
  minuteOfDay = WORK_START_MINUTE;
  return dayStart + minuteOfDay * MS_PER_MINUTE;
}

/**
 * บวกเวลา "ทำการ" (นาที) เข้ากับเวลาเริ่ม
 * ตัวอย่าง: ศุกร์ 16:00 + 60 นาที → จันทร์ 09:00 (ศุกร์เหลือ 30 นาที, จันทร์ใช้อีก 30 นาที)
 */
export function addBusinessMinutes(start: Date, minutes: number): Date {
  if (minutes <= 0) return new Date(start.getTime());

  let cursor = nextWorkingMoment(toLocalMs(start));
  let remaining = minutes;

  for (;;) {
    const dayStart = startOfLocalDay(cursor);
    const endOfWork = dayStart + WORK_END_MINUTE * MS_PER_MINUTE;
    const availableToday = (endOfWork - cursor) / MS_PER_MINUTE;
    if (remaining <= availableToday) {
      return fromLocalMs(cursor + remaining * MS_PER_MINUTE);
    }
    remaining -= availableToday;
    cursor = nextWorkingMoment(endOfWork);
  }
}

/** นับจำนวนนาที "ทำการ" ระหว่างสองเวลา (ถ้า to <= from ได้ 0) */
export function businessMinutesBetween(from: Date, to: Date): number {
  const fromMs = toLocalMs(from);
  const toMs = toLocalMs(to);
  if (toMs <= fromMs) return 0;

  let total = 0;
  for (let day = startOfLocalDay(fromMs); day <= toMs; day += MS_PER_DAY) {
    if (!isWeekday(day)) continue;
    const openAt = day + WORK_START_MINUTE * MS_PER_MINUTE;
    const closeAt = day + WORK_END_MINUTE * MS_PER_MINUTE;
    const overlapStart = Math.max(openAt, fromMs);
    const overlapEnd = Math.min(closeAt, toMs);
    if (overlapEnd > overlapStart) total += (overlapEnd - overlapStart) / MS_PER_MINUTE;
  }
  return Math.round(total);
}
