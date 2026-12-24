import { describe, expect, it } from 'vitest';
import { calculatePriority } from '../../src/domain/priority.js';
import { LEVELS } from '../../src/domain/types.js';

describe('calculatePriority (ITIL matrix)', () => {
  // ตารางตาม CLAUDE.md ข้อ 3.2
  const expected = {
    high: { high: 'p1', medium: 'p2', low: 'p3' },
    medium: { high: 'p2', medium: 'p3', low: 'p4' },
    low: { high: 'p3', medium: 'p4', low: 'p4' },
  } as const;

  for (const impact of LEVELS) {
    for (const urgency of LEVELS) {
      it(`impact=${impact}, urgency=${urgency} → ${expected[impact][urgency]}`, () => {
        expect(calculatePriority(impact, urgency)).toBe(expected[impact][urgency]);
      });
    }
  }
});
