import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

/**
 * Access token (JWT) อายุสั้น 15 นาที — เก็บใน "หน่วยความจำ" ของ frontend ส่งใน header Authorization
 * ใน token เก็บแค่ user id (sub) เท่านั้น: role และสถานะ active อ่านจาก DB ทุก request
 * จึงเปลี่ยน role / deactivate แล้วมีผลทันที ไม่ต้องรอ token หมดอายุ
 */
const secret = new TextEncoder().encode(env.JWT_SECRET);
const ISSUER = 'it-repair-ticketing';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export async function signAccessToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret);
}

/** คืน user id ถ้า token ถูกต้องและยังไม่หมดอายุ ไม่งั้นคืน null */
export async function verifyAccessToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
