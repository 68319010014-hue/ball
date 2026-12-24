import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { REFRESH_COOKIE_NAME, clearRefreshCookie, setRefreshCookie } from '../lib/refresh-token.js';
import { currentUser } from '../middleware/authenticate.js';
import * as auth from '../services/auth.service.js';

/** ส่ง access token ใน JSON และ refresh token ใน cookie (httpOnly) */
function sendSession(
  res: Response,
  session: { accessToken: string; expiresIn: number; refreshToken: string; user: auth.PublicUser },
  status = 200,
) {
  setRefreshCookie(res, session.refreshToken);
  res.status(status).json({
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
    user: session.user,
  });
}

export async function register(req: Request, res: Response) {
  const user = await auth.register(req.body, req.ip);
  res.status(201).json(user);
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as { email: string; password: string };
  sendSession(res, await auth.login(email, password, req.ip));
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!token) throw AppError.unauthorized('ไม่พบ session');
  try {
    sendSession(res, await auth.refresh(token));
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await auth.logout(req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined);
  clearRefreshCookie(res);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  res.json(await auth.getMe(currentUser(req).id));
}

export async function updateMe(req: Request, res: Response) {
  res.json(await auth.updateMe(currentUser(req).id, req.body));
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = req.body as {
    currentPassword: string;
    newPassword: string;
  };
  sendSession(res, await auth.changePassword(currentUser(req).id, currentPassword, newPassword));
}
