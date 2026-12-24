import { addBusinessMinutes, businessMinutesBetween } from './business-hours.js';
import type { Status } from './types.js';

export interface SlaPolicy {
  responseMinutes: number;
  resolutionMinutes: number;
}

/** วันครบกำหนด (SLA due) ตอนสร้าง หรือตอนคำนวณใหม่ (เปลี่ยน priority / กลับมาทำต่อ) */
export function computeDueDates(input: {
  createdAt: Date;
  policy: SlaPolicy;
  /** เวลาทำการที่นาฬิกาหยุดนับสะสมไปแล้ว (On Hold / Resolved) — บวกเพิ่มให้ due date ของ resolution */
  pausedMinutes?: number;
}) {
  const { createdAt, policy, pausedMinutes = 0 } = input;
  return {
    responseDueAt: addBusinessMinutes(createdAt, policy.responseMinutes),
    resolutionDueAt: addBusinessMinutes(createdAt, policy.resolutionMinutes + pausedMinutes),
  };
}

/** เวลาทำการที่หยุดนับไปตั้งแต่ pausedAt จนถึง now (ใช้ตอน resume / reopen) */
export function pausedBusinessMinutes(pausedAt: Date, now: Date): number {
  return businessMinutesBetween(pausedAt, now);
}

export type SlaStatus =
  | 'pending' // ยังอยู่ในกำหนด
  | 'at_risk' // ใกล้เกินกำหนด (เหลือ ≤ 60 นาทีทำการ)
  | 'breached' // เกินกำหนดแล้ว
  | 'met' // เสร็จทันกำหนด
  | 'missed' // เสร็จแล้วแต่เกินกำหนด
  | 'paused' // นาฬิกาหยุดนับ (On Hold / Resolved)
  | 'not_applicable'; // ยกเลิกงาน

export interface SlaSnapshotInput {
  status: Status;
  responseDueAt: Date;
  resolutionDueAt: Date;
  firstAssignedAt: Date | null;
  resolvedAt: Date | null;
  slaPausedAt: Date | null;
  now: Date;
}

const AT_RISK_MINUTES = 60;

/** สรุปสถานะ SLA ของ ticket ณ เวลานี้ (ใช้แสดงผลและสร้างรายงาน) */
export function evaluateSla(input: SlaSnapshotInput): {
  response: SlaStatus;
  resolution: SlaStatus;
} {
  const { status, now } = input;
  if (status === 'cancelled') return { response: 'not_applicable', resolution: 'not_applicable' };

  // Response: นับถึงตอนมีคนรับงานครั้งแรก
  let response: SlaStatus;
  if (input.firstAssignedAt) {
    response = input.firstAssignedAt <= input.responseDueAt ? 'met' : 'missed';
  } else if (now > input.responseDueAt) {
    response = 'breached';
  } else {
    response = riskOrPending(now, input.responseDueAt);
  }

  // Resolution: นับถึงตอนแก้เสร็จ (Resolved) — Closed ใช้ resolved_at เดิม
  let resolution: SlaStatus;
  if (status === 'resolved' || status === 'closed') {
    const finishedAt = input.resolvedAt ?? now;
    resolution = finishedAt <= input.resolutionDueAt ? 'met' : 'missed';
  } else if (input.slaPausedAt) {
    resolution = 'paused';
  } else if (now > input.resolutionDueAt) {
    resolution = 'breached';
  } else {
    resolution = riskOrPending(now, input.resolutionDueAt);
  }

  return { response, resolution };
}

function riskOrPending(now: Date, due: Date): SlaStatus {
  return businessMinutesBetween(now, due) <= AT_RISK_MINUTES ? 'at_risk' : 'pending';
}
