import { z } from 'zod';

export const uuidParam = z.object({ id: z.string().uuid('id ต้องเป็น UUID') });
export const intIdParam = z.object({ id: z.coerce.number().int().positive() });
