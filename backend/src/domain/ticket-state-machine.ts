import type { Role, Status } from './types.js';

/**
 * State machine ของ ticket — หัวใจของระบบ
 * ทุกการเปลี่ยนสถานะต้องผ่านฟังก์ชันในไฟล์นี้ ห้ามข้ามขั้น (เช่น open → closed ไม่ได้)
 * เป็นฟังก์ชันล้วน (ไม่แตะ DB) จึงทดสอบง่ายมาก
 */
export type TicketAction =
  | 'claim'
  | 'release'
  | 'assign'
  | 'start'
  | 'hold'
  | 'resume'
  | 'resolve'
  | 'close'
  | 'reopen'
  | 'cancel';

export const TICKET_ACTIONS: readonly TicketAction[] = [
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
];

export interface TicketForTransition {
  status: Status;
  requesterId: string;
  assigneeId: string | null;
}

export interface Actor {
  id: string;
  role: Role;
}

export type TransitionResult =
  { ok: true; to: Status } | { ok: false; reason: 'invalid_state' | 'forbidden'; message: string };

/** ใครคือ "เจ้าของงาน" ที่ทำ action ได้ */
type Who = 'requester' | 'assignee' | 'technician' | 'admin';

interface Rule {
  /** สถานะที่เริ่มทำ action นี้ได้ → สถานะปลายทาง (null = คงสถานะเดิม เช่น เปลี่ยนช่าง) */
  from: Partial<Record<Status, Status | null>>;
  /** ใครทำได้ (ขึ้นกับสถานะปัจจุบัน ถ้าไม่ระบุใช้ default) */
  who: Who[];
  whoByStatus?: Partial<Record<Status, Who[]>>;
}

const RULES: Record<TicketAction, Rule> = {
  // ช่างรับงานจากคิวเอง (Admin ใช้ assign แทน)
  claim: { from: { open: 'assigned' }, who: ['technician'] },
  // คืนงานกลับคิว
  release: { from: { assigned: 'open' }, who: ['assignee', 'admin'] },
  // Admin มอบหมาย / เปลี่ยนช่าง (เปลี่ยนช่างไม่เปลี่ยนสถานะ)
  assign: {
    from: { open: 'assigned', assigned: null, in_progress: null, on_hold: null },
    who: ['admin'],
  },
  start: { from: { assigned: 'in_progress' }, who: ['assignee', 'admin'] },
  hold: { from: { in_progress: 'on_hold' }, who: ['assignee', 'admin'] },
  resume: { from: { on_hold: 'in_progress' }, who: ['assignee', 'admin'] },
  resolve: { from: { in_progress: 'resolved' }, who: ['assignee', 'admin'] },
  close: { from: { resolved: 'closed' }, who: ['requester', 'admin'] },
  // reopen เฉพาะเจ้าของ ticket — กลับไปหาช่างคนเดิม
  reopen: { from: { resolved: 'in_progress' }, who: ['requester'] },
  cancel: {
    from: {
      open: 'cancelled',
      assigned: 'cancelled',
      in_progress: 'cancelled',
      on_hold: 'cancelled',
    },
    who: ['admin'],
    // งานที่ยังไม่มีคนรับ เจ้าของยกเลิกเองได้
    whoByStatus: { open: ['requester', 'admin'] },
  },
};

function isWho(who: Who, ticket: TicketForTransition, actor: Actor): boolean {
  switch (who) {
    case 'requester':
      return ticket.requesterId === actor.id;
    case 'assignee':
      return actor.role === 'technician' && ticket.assigneeId === actor.id;
    case 'technician':
      return actor.role === 'technician';
    case 'admin':
      return actor.role === 'admin';
  }
}

/** ตรวจว่า actor ทำ action นี้กับ ticket นี้ได้ไหม (สถานะถูกต้อง + มีสิทธิ์) */
export function checkTransition(
  action: TicketAction,
  ticket: TicketForTransition,
  actor: Actor,
): TransitionResult {
  const rule = RULES[action];

  if (!(ticket.status in rule.from)) {
    return {
      ok: false,
      reason: 'invalid_state',
      message: `ไม่สามารถทำ "${action}" ได้เมื่อ ticket อยู่ในสถานะ ${ticket.status}`,
    };
  }

  const allowedWho = rule.whoByStatus?.[ticket.status] ?? rule.who;
  if (!allowedWho.some((who) => isWho(who, ticket, actor))) {
    return {
      ok: false,
      reason: 'forbidden',
      message: `คุณไม่มีสิทธิ์ทำ "${action}" กับ ticket นี้`,
    };
  }

  const to = rule.from[ticket.status];
  return { ok: true, to: to ?? ticket.status };
}

/** รายการ action ที่ actor ทำได้ตอนนี้ — backend ส่งให้ frontend เพื่อแสดงปุ่ม (ไม่ต้องเขียนกฎซ้ำสองที่) */
export function availableActions(ticket: TicketForTransition, actor: Actor): TicketAction[] {
  return TICKET_ACTIONS.filter((action) => checkTransition(action, ticket, actor).ok);
}
