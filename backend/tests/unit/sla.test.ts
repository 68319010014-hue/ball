import { describe, expect, it } from 'vitest';
import { computeDueDates, evaluateSla, pausedBusinessMinutes } from '../../src/domain/sla.js';

const th = (s: string) => new Date(`${s}:00+07:00`);
const p2 = { responseMinutes: 60, resolutionMinutes: 480 };

describe('computeDueDates', () => {
  it('P2 สร้างจันทร์ 09:00 → response 10:00, resolution จันทร์ 16:30 + ... (480 นาที = 1 วันทำการ)', () => {
    const due = computeDueDates({ createdAt: th('2026-12-21T09:00'), policy: p2 });
    expect(due.responseDueAt).toEqual(th('2026-12-21T10:00'));
    // 09:00 + 480 นาที: วันจันทร์เหลือ 450 → ที่เหลือ 30 นาที ไปอังคาร 09:00
    expect(due.resolutionDueAt).toEqual(th('2026-12-22T09:00'));
  });

  it('เวลาที่หยุดนับ (On Hold) ถูกบวกเข้า resolution due', () => {
    const due = computeDueDates({
      createdAt: th('2026-12-21T09:00'),
      policy: p2,
      pausedMinutes: 60,
    });
    expect(due.resolutionDueAt).toEqual(th('2026-12-22T10:00'));
  });
});

describe('pausedBusinessMinutes', () => {
  it('หยุดนับข้ามคืน นับเฉพาะเวลาทำการ', () => {
    expect(pausedBusinessMinutes(th('2026-12-21T16:00'), th('2026-12-22T09:00'))).toBe(60);
  });
});

describe('evaluateSla', () => {
  const base = {
    status: 'assigned' as const,
    responseDueAt: th('2026-12-21T10:00'),
    resolutionDueAt: th('2026-12-22T09:00'),
    firstAssignedAt: null,
    resolvedAt: null,
    slaPausedAt: null,
  };

  it('ยังไม่มีคนรับและยังไม่ถึงกำหนด = pending', () => {
    const r = evaluateSla({ ...base, status: 'open', now: th('2026-12-21T08:40') });
    expect(r.response).toBe('pending');
  });

  it('ใกล้ถึงกำหนด (เหลือ ≤ 60 นาที) = at_risk', () => {
    const r = evaluateSla({ ...base, status: 'open', now: th('2026-12-21T09:30') });
    expect(r.response).toBe('at_risk');
  });

  it('เกินกำหนดและยังไม่มีคนรับ = breached', () => {
    const r = evaluateSla({ ...base, status: 'open', now: th('2026-12-21T11:00') });
    expect(r.response).toBe('breached');
  });

  it('รับงานทันเวลา = met, รับช้า = missed', () => {
    const now = th('2026-12-21T12:00');
    expect(evaluateSla({ ...base, firstAssignedAt: th('2026-12-21T09:45'), now }).response).toBe(
      'met',
    );
    expect(evaluateSla({ ...base, firstAssignedAt: th('2026-12-21T10:30'), now }).response).toBe(
      'missed',
    );
  });

  it('On Hold (นาฬิกาหยุด) = paused และไม่ถูกนับว่าเกินกำหนด', () => {
    const r = evaluateSla({
      ...base,
      status: 'on_hold',
      firstAssignedAt: th('2026-12-21T09:30'),
      slaPausedAt: th('2026-12-21T11:00'),
      now: th('2026-12-30T09:00'),
    });
    expect(r.resolution).toBe('paused');
  });

  it('แก้เสร็จทัน = met, เสร็จช้า = missed', () => {
    const common = { ...base, status: 'resolved' as const, now: th('2026-12-23T09:00') };
    expect(evaluateSla({ ...common, resolvedAt: th('2026-12-22T08:45') }).resolution).toBe('met');
    expect(evaluateSla({ ...common, resolvedAt: th('2026-12-22T15:00') }).resolution).toBe(
      'missed',
    );
  });

  it('ยกเลิกงาน = not_applicable', () => {
    const r = evaluateSla({ ...base, status: 'cancelled', now: th('2026-12-29T09:00') });
    expect(r).toEqual({ response: 'not_applicable', resolution: 'not_applicable' });
  });
});
