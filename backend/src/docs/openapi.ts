import {
  extendZodWithOpenApi,
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

// เพิ่มความสามารถ .openapi() ให้ Zod — เอา schema เดียวกับที่ใช้ตรวจข้อมูลมาสร้างเอกสาร API ได้เลย
// (เขียนครั้งเดียว: ได้ทั้งตรวจข้อมูลจริงและเอกสาร ไม่ต้องดูแลสองที่)
extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

export const ProblemDetails = registry.register(
  'ProblemDetails',
  z
    .object({
      type: z.string().openapi({ example: 'about:blank' }),
      title: z.string().openapi({ example: 'Not Found' }),
      status: z.number().int().openapi({ example: 404 }),
      detail: z.string().optional(),
      instance: z.string().openapi({ example: '/api/v1/tickets/123' }),
      requestId: z.string().openapi({ description: 'เลขอ้างอิง request ใช้ค้น log' }),
      errors: z
        .array(z.object({ field: z.string(), message: z.string() }))
        .optional()
        .openapi({ description: 'มีเมื่อข้อมูลไม่ผ่านการตรวจ (422)' }),
    })
    .openapi('ProblemDetails', { description: 'รูปแบบ error มาตรฐาน RFC 9457' }),
);

export function buildOpenApiDocument() {
  // ใช้ import แบบมีผลข้างเคียง: ไฟล์ paths.ts ลงทะเบียน endpoint ทั้งหมดเข้า registry

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'IT Repair Ticketing API',
      version: '1.0.0',
      description: 'REST API ระบบแจ้งซ่อมอุปกรณ์ IT (วิทยาลัยอาชีวศึกษาสมมติ)',
    },
    servers: [{ url: '/api/v1' }],
  });
}
