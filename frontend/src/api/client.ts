import type { Session } from '@/types/api';

/**
 * ตัวเรียก API กลาง
 * - access token เก็บ "ในหน่วยความจำ" (ตัวแปรโมดูล) ไม่ใช้ localStorage → XSS อ่านไม่ได้ง่าย ๆ
 * - ได้ 401 → ต่ออายุด้วย refresh cookie (httpOnly) แล้วลองใหม่ 1 ครั้ง
 * - รีเฟรชหน้า token หาย → AuthProvider เรียก refresh ตอนเริ่มเพื่อขอใหม่
 */
const BASE = '/api/v1';

let accessToken: string | null = null;
let onSessionLost: (() => void) | null = null;
let refreshInFlight: Promise<Session | null> | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const setSessionLostHandler = (fn: (() => void) | null) => {
  onSessionLost = fn;
};

export interface ProblemDetails {
  title: string;
  status: number;
  detail?: string;
  code?: string;
  requestId?: string;
  errors?: Array<{ field: string; message: string }>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails | null;
  constructor(status: number, problem: ProblemDetails | null) {
    super(problem?.detail ?? problem?.title ?? `ส่งคำขอไม่สำเร็จ (${status})`);
    this.status = status;
    this.problem = problem;
  }
  /** ข้อความผิดพลาดตามฟิลด์ (จาก 422) */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.problem?.errors ?? []).map((e) => [e.field, e.message]));
  }
}

function buildUrl(path: string, query?: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${BASE}${path}${qs ? `?${qs}` : ''}`;
}

/** ต่ออายุ token — ถ้ามีหลายคำขอล้มพร้อมกัน ใช้ผลของการต่ออายุครั้งเดียวร่วมกัน (กันใช้ refresh token ซ้ำ) */
export function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) return null;
      const session = (await res.json()) as Session;
      accessToken = session.accessToken;
      return session;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, unknown>;
  /** false = ไม่แนบ token และไม่ต่ออายุอัตโนมัติ (เช่น login) */
  auth?: boolean;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true } = options;

  const send = () =>
    fetch(buildUrl(path, query), {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(auth && accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  let res = await send();
  if (res.status === 401 && auth) {
    const session = await refreshSession();
    if (session) res = await send();
    else {
      accessToken = null;
      onSessionLost?.();
    }
  }

  if (res.status === 204) return undefined as T;
  const isJson = res.headers.get('content-type')?.includes('json');
  const data: unknown = isJson ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, (data as ProblemDetails | null) ?? null);
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, unknown>) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown, auth = true) =>
    request<T>(path, { method: 'POST', body: body ?? {}, auth }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
};
