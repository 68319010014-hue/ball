/** ชนิดข้อมูลกลางของ domain — ตรงกับ enum ใน database/migrations/001 */
export const ROLES = ['user', 'technician', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'on_hold',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type Status = (typeof STATUSES)[number];

export const LEVELS = ['low', 'medium', 'high'] as const;
export type Level = (typeof LEVELS)[number];

export const PRIORITIES = ['p1', 'p2', 'p3', 'p4'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const HOLD_REASONS = ['waiting_parts', 'waiting_requester', 'waiting_vendor'] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export const TERMINAL_STATUSES: readonly Status[] = ['closed', 'cancelled'];
