import { z } from 'zod';
import { HOLD_REASONS, LEVELS, PRIORITIES, STATUSES } from '../domain/types.js';
import { paginationQuery } from '../lib/pagination.js';

const title = z.string().trim().min(3, 'หัวข้อสั้นเกินไป').max(200);
const description = z.string().trim().min(5, 'รายละเอียดสั้นเกินไป').max(5000);
const reason = z.string().trim().min(3, 'กรุณาระบุเหตุผล').max(1000);

export const createTicketBody = z.object({
  title,
  description,
  categoryId: z.number().int().positive(),
  locationId: z.number().int().positive(),
  assetId: z.number().int().positive().nullable().optional(),
  impact: z.enum(LEVELS),
  urgency: z.enum(LEVELS),
});

export const updateTicketBody = createTicketBody
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'ต้องส่งข้อมูลอย่างน้อย 1 ฟิลด์');

export const listTicketsQuery = paginationQuery.extend({
  view: z.enum(['queue', 'mine']).default('mine'),
  q: z.string().trim().max(100).optional(),
  status: z
    .string()
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(STATUSES)).min(1))
    .optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  assetId: z.coerce.number().int().positive().optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: z.string().uuid().optional(),
  requesterId: z.string().uuid().optional(),
  overdue: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sort: z
    .enum(['createdAt', 'updatedAt', 'priority', 'resolutionDueAt', 'ticketNo'])
    .default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const assignBody = z.object({ assigneeId: z.string().uuid(), note: reason.optional() });
export const holdBody = z.object({ reason: z.enum(HOLD_REASONS), note: reason.optional() });
export const resolveBody = z.object({ resolutionNote: reason });
export const cancelBody = z.object({ reason });
export const reopenBody = z.object({ reason });
export const closeBody = z.object({
  csatScore: z.number().int().min(1).max(5).optional(),
  csatComment: z.string().trim().max(1000).optional(),
});
export const priorityBody = z.object({ priority: z.enum(PRIORITIES), reason });

export const commentBody = z.object({
  body: z.string().trim().min(1, 'กรุณาพิมพ์ข้อความ').max(3000),
  visibility: z.enum(['public', 'internal']).default('public'),
});
