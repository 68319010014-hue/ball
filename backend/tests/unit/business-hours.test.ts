import { describe, expect, it } from 'vitest';
import { addBusinessMinutes, businessMinutesBetween } from '../../src/domain/business-hours.js';

// 2026-12-21 เป็นวันจันทร์ ... 2026-12-25 ศุกร์, 26 เสาร์, 27 อาทิตย์, 28 จันทร์
const th = (s: string) => new Date(`${s}:00+07:00`);
const iso = (d: Date) => d.toISOString();

describe('addBusinessMinutes', () => {
  it('ในเวลาทำการ: จันทร์ 09:00 + 30 นาที = 09:30', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T09:00'), 30))).toBe(iso(th('2026-12-21T09:30')));
  });

  it('ข้ามเลิกงาน: จันทร์ 16:00 + 60 นาที = อังคาร 09:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T16:00'), 60))).toBe(iso(th('2026-12-22T09:00')));
  });

  it('ข้ามสุดสัปดาห์: ศุกร์ 16:00 + 60 นาที = จันทร์ 09:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-25T16:00'), 60))).toBe(iso(th('2026-12-28T09:00')));
  });

  it('สร้างนอกเวลาทำการ (ก่อนเปิด): จันทร์ 07:00 + 30 นาที = 09:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T07:00'), 30))).toBe(iso(th('2026-12-21T09:00')));
  });

  it('สร้างนอกเวลาทำการ (หลังเลิก): ศุกร์ 20:00 + 30 นาที = จันทร์ 09:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-25T20:00'), 30))).toBe(iso(th('2026-12-28T09:00')));
  });

  it('สร้างวันเสาร์: เสาร์ 10:00 + 30 นาที = จันทร์ 09:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-26T10:00'), 30))).toBe(iso(th('2026-12-28T09:00')));
  });

  it('พอดีเลิกงาน: จันทร์ 15:30 + 60 นาที = 16:30 (ไม่เลื่อนไปวันถัดไป)', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T15:30'), 60))).toBe(iso(th('2026-12-21T16:30')));
  });

  it('1 วันทำการ (480 นาที) จากจันทร์ 08:30 = จันทร์ 16:30', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T08:30'), 480))).toBe(iso(th('2026-12-21T16:30')));
  });

  it('P4 resolution 2400 นาที (5 วัน) จากจันทร์ 10:00 = จันทร์ถัดไป 10:00', () => {
    expect(iso(addBusinessMinutes(th('2026-12-21T10:00'), 2400))).toBe(iso(th('2026-12-28T10:00')));
  });

  it('0 นาที คืนเวลาเดิม', () => {
    const start = th('2026-12-26T10:00');
    expect(iso(addBusinessMinutes(start, 0))).toBe(iso(start));
  });
});

describe('businessMinutesBetween', () => {
  it('ภายในวันเดียว', () => {
    expect(businessMinutesBetween(th('2026-12-21T09:00'), th('2026-12-21T10:30'))).toBe(90);
  });

  it('ข้ามคืน: จันทร์ 16:00 → อังคาร 09:00 = 30 + 30 = 60', () => {
    expect(businessMinutesBetween(th('2026-12-21T16:00'), th('2026-12-22T09:00'))).toBe(60);
  });

  it('ข้ามสุดสัปดาห์ไม่นับเสาร์-อาทิตย์', () => {
    expect(businessMinutesBetween(th('2026-12-25T16:00'), th('2026-12-28T09:00'))).toBe(60);
  });

  it('ช่วงที่ทั้งหมดอยู่นอกเวลาทำการ = 0', () => {
    expect(businessMinutesBetween(th('2026-12-26T09:00'), th('2026-12-27T17:00'))).toBe(0);
    expect(businessMinutesBetween(th('2026-12-21T17:00'), th('2026-12-21T23:00'))).toBe(0);
  });

  it('to <= from = 0', () => {
    expect(businessMinutesBetween(th('2026-12-21T10:00'), th('2026-12-21T09:00'))).toBe(0);
  });

  it('สอดคล้องกับ addBusinessMinutes (ไปกลับได้ค่าเดิม)', () => {
    const start = th('2026-12-23T14:10');
    for (const minutes of [1, 45, 480, 1000, 2400]) {
      const end = addBusinessMinutes(start, minutes);
      expect(businessMinutesBetween(start, end)).toBe(minutes);
    }
  });
});
