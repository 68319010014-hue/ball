import { describe, expect, it } from 'vitest';
import { bangkokYear, formatTicketNo } from '../../src/domain/ticket-number.js';

describe('ticket number', () => {
  it('จัดรูปแบบ TKT-ปี-เลข 4 หลัก', () => {
    expect(formatTicketNo(2026, 1)).toBe('TKT-2026-0001');
    expect(formatTicketNo(2026, 123)).toBe('TKT-2026-0123');
    expect(formatTicketNo(2027, 12345)).toBe('TKT-2027-12345');
  });

  it('ปีใช้เวลาไทย: 31 ธ.ค. 2026 17:30 UTC = 1 ม.ค. 2027 เวลาไทย', () => {
    expect(bangkokYear(new Date('2026-12-31T16:59:59Z'))).toBe(2026);
    expect(bangkokYear(new Date('2026-12-31T17:00:00Z'))).toBe(2027);
  });
});
