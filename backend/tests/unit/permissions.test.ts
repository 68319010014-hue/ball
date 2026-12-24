import { describe, expect, it } from 'vitest';
import {
  canAttach,
  canChangePriority,
  canComment,
  canEditTicket,
  canViewInternalNotes,
  canViewTicket,
} from '../../src/domain/permissions.js';
import type { Status } from '../../src/domain/types.js';

const user = { id: 'u1', role: 'user' as const };
const other = { id: 'u2', role: 'user' as const };
const tech = { id: 't1', role: 'technician' as const };
const otherTech = { id: 't2', role: 'technician' as const };
const admin = { id: 'a1', role: 'admin' as const };
const t = (status: Status, assigneeId: string | null = null) => ({
  status,
  requesterId: user.id,
  assigneeId,
});

describe('canViewTicket', () => {
  it('User เห็นเฉพาะของตัวเอง', () => {
    expect(canViewTicket(user, t('open'))).toBe(true);
    expect(canViewTicket(other, t('open'))).toBe(false);
  });
  it('ช่างเห็นคิว open และงานของตัวเอง แต่ไม่เห็นงานของช่างคนอื่น', () => {
    expect(canViewTicket(tech, t('open'))).toBe(true);
    expect(canViewTicket(tech, t('in_progress', tech.id))).toBe(true);
    expect(canViewTicket(otherTech, t('in_progress', tech.id))).toBe(false);
  });
  it('Admin เห็นทั้งหมด', () => {
    expect(canViewTicket(admin, t('closed', tech.id))).toBe(true);
  });
});

describe('internal notes / edit / comment / priority', () => {
  it('หมายเหตุภายในเห็นเฉพาะช่างและ Admin', () => {
    expect(canViewInternalNotes(user)).toBe(false);
    expect(canViewInternalNotes(tech)).toBe(true);
    expect(canViewInternalNotes(admin)).toBe(true);
  });
  it('เจ้าของแก้ไขได้เฉพาะตอน open', () => {
    expect(canEditTicket(user, t('open'))).toBe(true);
    expect(canEditTicket(user, t('assigned', tech.id))).toBe(false);
    expect(canEditTicket(other, t('open'))).toBe(false);
    expect(canEditTicket(admin, t('open'))).toBe(false);
  });
  it('คอมเมนต์/แนบรูป: ผู้เกี่ยวข้องเท่านั้น และปิดรับเมื่อ closed/cancelled', () => {
    expect(canComment(user, t('in_progress', tech.id))).toBe(true);
    expect(canComment(tech, t('in_progress', tech.id))).toBe(true);
    expect(canComment(otherTech, t('in_progress', tech.id))).toBe(false);
    expect(canComment(tech, t('open'))).toBe(false); // งานในคิวดูได้อย่างเดียว
    expect(canComment(user, t('closed', tech.id))).toBe(false);
    expect(canAttach(admin, t('cancelled'))).toBe(false);
    expect(canAttach(admin, t('assigned', tech.id))).toBe(true);
  });
  it('ปรับ priority: ช่างเจ้าของงาน/Admin ตอนงานยังไม่ resolved', () => {
    expect(canChangePriority(tech, t('in_progress', tech.id))).toBe(true);
    expect(canChangePriority(otherTech, t('in_progress', tech.id))).toBe(false);
    expect(canChangePriority(user, t('open'))).toBe(false);
    expect(canChangePriority(admin, t('on_hold', tech.id))).toBe(true);
    expect(canChangePriority(admin, t('resolved', tech.id))).toBe(false);
  });
});
