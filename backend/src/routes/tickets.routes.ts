import { Router } from 'express';
import * as c from '../controllers/tickets.controller.js';
import { authenticate, authorize } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { confirmBody, uploadUrlBody } from '../schemas/attachments.js';
import { uuidParam } from '../schemas/common.js';
import * as s from '../schemas/tickets.js';

export const ticketsRouter = Router();

ticketsRouter.use(authenticate());

const id = { params: uuidParam };

ticketsRouter.get('/', validate({ query: s.listTicketsQuery }), c.list);
// ผู้สร้าง ticket เป็น User เท่านั้น (ตามบรีฟ)
ticketsRouter.post('/', authorize('user'), validate({ body: s.createTicketBody }), c.create);
ticketsRouter.get('/:id', validate(id), c.get);
ticketsRouter.patch(
  '/:id',
  authorize('user'),
  validate({ ...id, body: s.updateTicketBody }),
  c.update,
);

// เปลี่ยนสถานะ — แยก endpoint ตาม action เพราะแต่ละอันมีสิทธิ์และข้อมูลที่ต้องส่งต่างกัน
// สิทธิ์จริงตรวจใน state machine (domain/ticket-state-machine.ts) ทุก endpoint
ticketsRouter.post('/:id/claim', validate(id), c.claim);
ticketsRouter.post('/:id/release', validate(id), c.release);
ticketsRouter.post('/:id/assign', validate({ ...id, body: s.assignBody }), c.assign);
ticketsRouter.post('/:id/start', validate(id), c.start);
ticketsRouter.post('/:id/hold', validate({ ...id, body: s.holdBody }), c.hold);
ticketsRouter.post('/:id/resume', validate(id), c.resume);
ticketsRouter.post('/:id/resolve', validate({ ...id, body: s.resolveBody }), c.resolve);
ticketsRouter.post('/:id/close', validate({ ...id, body: s.closeBody }), c.close);
ticketsRouter.post('/:id/reopen', validate({ ...id, body: s.reopenBody }), c.reopen);
ticketsRouter.post('/:id/cancel', validate({ ...id, body: s.cancelBody }), c.cancel);

ticketsRouter.patch('/:id/priority', validate({ ...id, body: s.priorityBody }), c.changePriority);
ticketsRouter.get('/:id/events', validate(id), c.events);
ticketsRouter.get('/:id/comments', validate(id), c.comments);
ticketsRouter.post('/:id/comments', validate({ ...id, body: s.commentBody }), c.addComment);

// รูปแนบ: ขอ signed upload URL → browser อัปโหลดตรงเข้า Storage → ยืนยันกับ backend
ticketsRouter.get('/:id/attachments', validate(id), c.attachmentList);
ticketsRouter.post(
  '/:id/attachments/upload-url',
  validate({ ...id, body: uploadUrlBody }),
  c.attachmentUploadUrl,
);
ticketsRouter.post('/:id/attachments', validate({ ...id, body: confirmBody }), c.attachmentConfirm);
