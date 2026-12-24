import request from 'supertest';
import app from '../../src/app.js';
import { TEST_PASSWORD } from './db.js';

export const api = () => request(app);

/** ล็อกอินแล้วคืน access token + cookie ที่ใช้ต่ออายุ */
export async function login(email: string, password = TEST_PASSWORD) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200)
    throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  const cookies = res.headers['set-cookie'] as unknown as string[];
  return { token: res.body.accessToken as string, cookies, user: res.body.user };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
