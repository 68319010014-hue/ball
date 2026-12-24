import { z } from 'zod';

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_TICKET = 5;

export const uploadUrlBody = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.enum(ALLOWED_MIME_TYPES, { message: 'รองรับเฉพาะไฟล์ jpg, png, webp' }),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES, 'ไฟล์ต้องไม่เกิน 5 MB'),
});

export const confirmBody = z.object({
  storagePath: z.string().min(1).max(300),
  fileName: z.string().trim().min(1).max(200),
});
