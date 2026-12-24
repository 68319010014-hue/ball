import type { Level, Priority } from './types.js';

/**
 * ITIL Priority Matrix: Impact (กระทบกว้างแค่ไหน) × Urgency (เร่งแค่ไหน) → Priority
 *
 *                 Urgency
 *   Impact     High   Medium   Low
 *   High        P1      P2      P3
 *   Medium      P2      P3      P4
 *   Low         P3      P4      P4
 */
const MATRIX: Record<Level, Record<Level, Priority>> = {
  high: { high: 'p1', medium: 'p2', low: 'p3' },
  medium: { high: 'p2', medium: 'p3', low: 'p4' },
  low: { high: 'p3', medium: 'p4', low: 'p4' },
};

export function calculatePriority(impact: Level, urgency: Level): Priority {
  return MATRIX[impact][urgency];
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  p1: 'P1 Critical',
  p2: 'P2 High',
  p3: 'P3 Medium',
  p4: 'P4 Low',
};
