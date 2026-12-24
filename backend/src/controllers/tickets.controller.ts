import type { Request, Response } from 'express';
import type { HoldReason } from '../domain/types.js';
import type { TicketAction } from '../domain/ticket-state-machine.js';
import { currentUser } from '../middleware/authenticate.js';
import * as attachments from '../services/attachments.service.js';
import * as tickets from '../services/tickets.service.js';

const actorOf = (req: Request) => {
  const { id, role } = currentUser(req);
  return { id, role };
};

export const list = async (req: Request, res: Response) => {
  res.json(await tickets.listTickets(req.valid.query, actorOf(req)));
};

export const create = async (req: Request, res: Response) => {
  res.status(201).json(await tickets.createTicket(req.body, actorOf(req)));
};

export const get = async (req: Request, res: Response) => {
  res.json(await tickets.getTicket(req.valid.params.id, actorOf(req)));
};

export const update = async (req: Request, res: Response) => {
  res.json(await tickets.updateTicket(req.valid.params.id, actorOf(req), req.body));
};

/** สร้าง handler ของ action หนึ่ง ๆ: แปลง body (ที่ผ่าน Zod แล้ว) → payload แล้วส่งเข้า state machine ผ่าน service */
function action<B = Record<string, never>>(
  name: TicketAction,
  toPayload: (body: B) => tickets.ActionPayload = () => ({}),
) {
  return async (req: Request, res: Response) => {
    const payload = toPayload((req.body ?? {}) as B);
    res.json(await tickets.performAction(req.valid.params.id, name, actorOf(req), payload));
  };
}

export const claim = action('claim');
export const release = action('release', (b: { reason?: string }) =>
  b.reason ? { reason: b.reason } : {},
);
export const assign = action('assign', (b: { assigneeId: string; note?: string }) => ({
  assigneeId: b.assigneeId,
  ...(b.note && { note: b.note }),
}));
export const start = action('start');
export const hold = action('hold', (b: { reason: HoldReason; note?: string }) => ({
  holdReason: b.reason,
  ...(b.note && { note: b.note }),
}));
export const resume = action('resume');
export const resolve = action('resolve', (b: { resolutionNote: string }) => ({
  resolutionNote: b.resolutionNote,
}));
export const close = action('close', (b: { csatScore?: number; csatComment?: string }) => ({
  csatScore: b.csatScore,
  csatComment: b.csatComment,
}));
export const reopen = action('reopen', (b: { reason: string }) => ({ reason: b.reason }));
export const cancel = action('cancel', (b: { reason: string }) => ({ reason: b.reason }));

export const changePriority = async (req: Request, res: Response) => {
  const { priority, reason } = req.body;
  res.json(await tickets.changePriority(req.valid.params.id, actorOf(req), priority, reason));
};

export const events = async (req: Request, res: Response) => {
  res.json(await tickets.listEvents(req.valid.params.id, actorOf(req)));
};

export const comments = async (req: Request, res: Response) => {
  res.json(await tickets.listComments(req.valid.params.id, actorOf(req)));
};

export const addComment = async (req: Request, res: Response) => {
  res.status(201).json(await tickets.addComment(req.valid.params.id, actorOf(req), req.body));
};

// ---------- รูปแนบ ----------

export const attachmentList = async (req: Request, res: Response) => {
  res.json(await attachments.listAttachments(req.valid.params.id, actorOf(req)));
};
export const attachmentUploadUrl = async (req: Request, res: Response) => {
  res.json(await attachments.requestUploadUrl(req.valid.params.id, actorOf(req), req.body));
};
export const attachmentConfirm = async (req: Request, res: Response) => {
  res
    .status(201)
    .json(await attachments.confirmUpload(req.valid.params.id, actorOf(req), req.body));
};
