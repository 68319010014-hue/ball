import { TERMINAL_STATUSES, type Role, type Status } from './types.js';

/**
 * สิทธิ์ "ดู/แก้/คอมเมนต์" ticket — ฟังก์ชันล้วน ไม่แตะ DB
 * (สิทธิ์ "เปลี่ยนสถานะ" อยู่ใน ticket-state-machine.ts)
 */
export interface TicketForPermission {
  status: Status;
  requesterId: string;
  assigneeId: string | null;
}

export interface PermissionActor {
  id: string;
  role: Role;
}

const isTerminal = (status: Status) => TERMINAL_STATUSES.includes(status);

/**
 * ใครเห็น ticket ไหนได้
 *  - User: เฉพาะของตัวเอง
 *  - Technician: คิวที่ยังไม่มีเจ้าของ (open) + งานของตัวเอง
 *  - Admin: ทั้งหมด
 */
export function canViewTicket(actor: PermissionActor, ticket: TicketForPermission): boolean {
  switch (actor.role) {
    case 'admin':
      return true;
    case 'technician':
      return ticket.status === 'open' || ticket.assigneeId === actor.id;
    case 'user':
      return ticket.requesterId === actor.id;
  }
}

/** หมายเหตุภายใน (internal) เห็นเฉพาะช่างและ Admin */
export function canViewInternalNotes(actor: PermissionActor): boolean {
  return actor.role === 'technician' || actor.role === 'admin';
}

/** เจ้าของแก้ไข ticket ได้เฉพาะตอน Open */
export function canEditTicket(actor: PermissionActor, ticket: TicketForPermission): boolean {
  return actor.role === 'user' && ticket.requesterId === actor.id && ticket.status === 'open';
}

/** ผู้ที่ "เกี่ยวข้อง" กับงาน: เจ้าของ, ช่างเจ้าของงาน, Admin */
function isInvolved(actor: PermissionActor, ticket: TicketForPermission): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role === 'technician') return ticket.assigneeId === actor.id;
  return ticket.requesterId === actor.id;
}

/** คอมเมนต์ / แนบรูปได้: ผู้เกี่ยวข้อง และงานยังไม่ Closed/Cancelled */
export function canComment(actor: PermissionActor, ticket: TicketForPermission): boolean {
  return !isTerminal(ticket.status) && isInvolved(actor, ticket);
}
export const canAttach = canComment;

/** เลือกเขียน "หมายเหตุภายใน" ได้เฉพาะช่างและ Admin */
export function canWriteInternalNote(actor: PermissionActor): boolean {
  return canViewInternalNotes(actor);
}

/** ปรับ priority: ช่างเจ้าของงาน หรือ Admin ตอนงานยังไม่จบ */
export function canChangePriority(actor: PermissionActor, ticket: TicketForPermission): boolean {
  if (isTerminal(ticket.status) || ticket.status === 'resolved') return false;
  if (actor.role === 'admin') return true;
  return actor.role === 'technician' && ticket.assigneeId === actor.id;
}
