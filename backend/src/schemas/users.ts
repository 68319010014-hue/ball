import { z } from 'zod';
import { ROLES } from '../domain/types.js';
import { paginationQuery } from '../lib/pagination.js';

export const listUsersQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const setRoleBody = z.object({ role: z.enum(ROLES) });
export const setStatusBody = z.object({ isActive: z.boolean() });
