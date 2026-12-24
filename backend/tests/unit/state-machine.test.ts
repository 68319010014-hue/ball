import { describe, expect, it } from 'vitest';
import {
  availableActions,
  checkTransition,
  type Actor,
  type TicketAction,
} from '../../src/domain/ticket-state-machine.js';
import { STATUSES, type Status } from '../../src/domain/types.js';

const requester: Actor = { id: 'u1', role: 'user' };
const otherUser: Actor = { id: 'u2', role: 'user' };
const tech: Actor = { id: 't1', role: 'technician' };
const otherTech: Actor = { id: 't2', role: 'technician' };
const admin: Actor = { id: 'a1', role: 'admin' };

const ticket = (status: Status, assigneeId: string | null = null) => ({
  status,
  requesterId: requester.id,
  assigneeId,
});

const to = (action: TicketAction, t: ReturnType<typeof ticket>, actor: Actor) => {
  const r = checkTransition(action, t, actor);
  return r.ok ? r.to : r.reason;
};

describe('state machine: เส้นทางที่ถูกต้อง', () => {
  it('claim: ช่างรับงาน open → assigned', () => {
    expect(to('claim', ticket('open'), tech)).toBe('assigned');
  });
  it('release: ช่างเจ้าของงานคืนงาน assigned → open', () => {
    expect(to('release', ticket('assigned', tech.id), tech)).toBe('open');
  });
  it('assign: Admin มอบหมาย open → assigned', () => {
    expect(to('assign', ticket('open'), admin)).toBe('assigned');
  });
  it('assign: Admin เปลี่ยนช่างตอนกำลังทำงาน สถานะคงเดิม', () => {
    expect(to('assign', ticket('in_progress', tech.id), admin)).toBe('in_progress');
    expect(to('assign', ticket('on_hold', tech.id), admin)).toBe('on_hold');
    expect(to('assign', ticket('assigned', tech.id), admin)).toBe('assigned');
  });
  it('start → hold → resume → resolve → close', () => {
    expect(to('start', ticket('assigned', tech.id), tech)).toBe('in_progress');
    expect(to('hold', ticket('in_progress', tech.id), tech)).toBe('on_hold');
    expect(to('resume', ticket('on_hold', tech.id), tech)).toBe('in_progress');
    expect(to('resolve', ticket('in_progress', tech.id), tech)).toBe('resolved');
    expect(to('close', ticket('resolved', tech.id), requester)).toBe('closed');
  });
  it('reopen: เจ้าของเปิดใหม่ resolved → in_progress', () => {
    expect(to('reopen', ticket('resolved', tech.id), requester)).toBe('in_progress');
  });
  it('cancel: เจ้าของยกเลิกได้ตอน open, Admin ยกเลิกได้ก่อน resolved', () => {
    expect(to('cancel', ticket('open'), requester)).toBe('cancelled');
    expect(to('cancel', ticket('open'), admin)).toBe('cancelled');
    for (const s of ['assigned', 'in_progress', 'on_hold'] as const) {
      expect(to('cancel', ticket(s, tech.id), admin)).toBe('cancelled');
    }
  });
});

describe('state machine: ห้ามข้ามขั้น / สถานะสุดท้าย', () => {
  it('open → closed ไม่ได้ (ไม่มี action ไหนพาไปได้)', () => {
    const reachable = (
      [
        'claim',
        'release',
        'assign',
        'start',
        'hold',
        'resume',
        'resolve',
        'close',
        'reopen',
        'cancel',
      ] as const
    ).filter((a) => {
      const r = checkTransition(a, ticket('open'), admin);
      return r.ok && r.to === 'closed';
    });
    expect(reachable).toEqual([]);
  });

  it('closed / cancelled เป็นสถานะสุดท้าย ไม่มี action ใดทำได้ (แม้เป็น Admin)', () => {
    for (const s of ['closed', 'cancelled'] as const) {
      expect(availableActions(ticket(s, tech.id), admin)).toEqual([]);
      expect(availableActions(ticket(s, tech.id), requester)).toEqual([]);
    }
  });

  it('resolve จาก assigned ไม่ได้ (ต้อง start ก่อน)', () => {
    expect(to('resolve', ticket('assigned', tech.id), tech)).toBe('invalid_state');
  });

  it('ทุกสถานะมี action ที่ถูกต้องอย่างน้อยสำหรับ Admin ยกเว้นสถานะสุดท้าย', () => {
    for (const s of STATUSES) {
      const actions = availableActions(ticket(s, s === 'open' ? null : tech.id), admin);
      if (s === 'closed' || s === 'cancelled') expect(actions).toEqual([]);
      else expect(actions.length).toBeGreaterThan(0);
    }
  });
});

describe('state machine: สิทธิ์', () => {
  it('ผู้ใช้อื่นยกเลิก/ปิดงานของคนอื่นไม่ได้', () => {
    expect(to('cancel', ticket('open'), otherUser)).toBe('forbidden');
    expect(to('close', ticket('resolved', tech.id), otherUser)).toBe('forbidden');
  });
  it('เจ้าของยกเลิกไม่ได้หลังมีคนรับงานแล้ว (ต้องให้ Admin)', () => {
    expect(to('cancel', ticket('assigned', tech.id), requester)).toBe('forbidden');
  });
  it('ช่างที่ไม่ใช่เจ้าของงานเปลี่ยนสถานะไม่ได้', () => {
    expect(to('start', ticket('assigned', tech.id), otherTech)).toBe('forbidden');
    expect(to('resolve', ticket('in_progress', tech.id), otherTech)).toBe('forbidden');
    expect(to('release', ticket('assigned', tech.id), otherTech)).toBe('forbidden');
  });
  it('ช่าง assign เองไม่ได้ (ต้องใช้ claim), ผู้ใช้ claim ไม่ได้', () => {
    expect(to('assign', ticket('open'), tech)).toBe('forbidden');
    expect(to('claim', ticket('open'), requester)).toBe('forbidden');
    expect(to('claim', ticket('open'), admin)).toBe('forbidden');
  });
  it('reopen ได้เฉพาะเจ้าของ (ช่างและ Admin ทำไม่ได้)', () => {
    expect(to('reopen', ticket('resolved', tech.id), admin)).toBe('forbidden');
    expect(to('reopen', ticket('resolved', tech.id), tech)).toBe('forbidden');
    expect(to('reopen', ticket('resolved', tech.id), otherUser)).toBe('forbidden');
  });
  it('availableActions ของแต่ละ role', () => {
    expect(availableActions(ticket('open'), requester)).toEqual(['cancel']);
    expect(availableActions(ticket('open'), tech)).toEqual(['claim']);
    expect(availableActions(ticket('assigned', tech.id), tech)).toEqual(['release', 'start']);
    expect(availableActions(ticket('resolved', tech.id), requester)).toEqual(['close', 'reopen']);
  });
});
