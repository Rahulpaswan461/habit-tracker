import type { User } from '@zenith/core';
import { API_URL } from '../config';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
  isNewUser: boolean;
}

/** Hooks the session store provides, so this module stays free of React. */
interface TokenHooks {
  getAccess: () => string | null;
  refresh: () => Promise<string | null>;
  onAuthLost: () => void;
}
let hooks: TokenHooks = { getAccess: () => null, refresh: async () => null, onAuthLost: () => {} };
export function setTokenHooks(h: TokenHooks) {
  hooks = h;
}

async function raw(path: string, init: RequestInit & { token?: string | null } = {}) {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string } }).error;
    throw new ApiError(res.status, err?.code ?? 'error', err?.message ?? 'Request failed.');
  }
  return body as T;
}

/** Unauthenticated GET. */
export async function publicGet<T>(path: string): Promise<T> {
  return parse<T>(await raw(path, { method: 'GET' }));
}

/** Unauthenticated POST. */
export async function publicRequest<T>(path: string, body?: unknown): Promise<T> {
  return parse<T>(await raw(path, { method: 'POST', body: JSON.stringify(body ?? {}) }));
}

/** Authenticated request; refreshes the access token once on 401. */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let token = hooks.getAccess() ?? (await hooks.refresh());
  if (!token) {
    hooks.onAuthLost();
    throw new ApiError(401, 'unauthorized', 'Sign in again.');
  }
  const init = { method, body: body === undefined ? undefined : JSON.stringify(body) };
  let res = await raw(path, { ...init, token });
  if (res.status === 401) {
    token = await hooks.refresh();
    if (!token) {
      hooks.onAuthLost();
      throw new ApiError(401, 'unauthorized', 'Sign in again.');
    }
    res = await raw(path, { ...init, token });
  }
  return parse<T>(res);
}
