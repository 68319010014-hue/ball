import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';

/**
 * Refresh token: ค่าสุ่มยาว ๆ (ไม่ใช่ JWT) อายุ 7 วัน เก็บใน httpOnly cookie
 * ใน DB เก็บเฉพาะ "hash" (SHA-256) — ต่อให้ DB รั่ว ก็เอา token ไปใช้ต่อไม่ได้
 */
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_COOKIE_NAME = 'refresh_token';

export const generateRefreshToken = () => randomBytes(48).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const cookieOptions = (): CookieOptions => ({
  httpOnly: true, // JavaScript ในหน้าเว็บอ่านไม่ได้ → XSS ขโมยไม่ได้
  secure: env.NODE_ENV === 'production', // production ส่งผ่าน HTTPS เท่านั้น
  sameSite: 'lax', // กัน CSRF เบื้องต้น
  path: '/api/v1/auth', // ส่ง cookie นี้เฉพาะตอนเรียก /auth/* เท่านั้น
});

export const setRefreshCookie = (res: Response, token: string) =>
  res.cookie(REFRESH_COOKIE_NAME, token, { ...cookieOptions(), maxAge: REFRESH_TOKEN_TTL_MS });

export const clearRefreshCookie = (res: Response) =>
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions());
