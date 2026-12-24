import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

// ไม่แตะ DB: ทดสอบเฉพาะรูปแบบ error และ header มาตรฐาน
describe('error handling (RFC 9457)', () => {
  const app = createApp();

  it('path ที่ไม่มี → 404 แบบ problem+json พร้อม requestId', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 404, title: 'Not Found', instance: '/api/v1/nope' });
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('JSON พังรูปแบบ → 400', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
  });

  it('ใส่ helmet header และเอกสาร Swagger เปิดได้', async () => {
    const health = await request(app).get('/api/v1/nope');
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    const docs = await request(app).get('/api/docs/');
    expect(docs.status).toBe(200);
  });
});
