import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';

describe('OpenAPI / Swagger', () => {
  it('สร้างเอกสารได้ครบและมี security scheme + endpoint หลัก', async () => {
    const { buildOpenApiDocument } = await import('../../src/docs/openapi.js');
    const doc = buildOpenApiDocument();
    expect(doc.openapi).toBe('3.1.0');
    const paths = Object.keys(doc.paths ?? {});
    expect(paths.length).toBeGreaterThanOrEqual(40);
    for (const p of [
      '/auth/login',
      '/tickets',
      '/tickets/{id}/claim',
      '/dashboard/summary',
      '/health',
    ]) {
      expect(paths).toContain(p);
    }
    expect(doc.components?.securitySchemes).toHaveProperty('bearerAuth');
  });

  it('หน้า /api/docs เปิดได้', async () => {
    const res = await request(app).get('/api/docs/');
    expect(res.status).toBe(200);
  });
});
