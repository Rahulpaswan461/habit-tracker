/**
 * End-to-end check against your real Supabase project, through the running API.
 * Sends no email: a temporary user on the reserved example.com domain gets its
 * sign-in code from Supabase's admin API. The user is deleted at the end.
 *
 *   npm run dev:api            (in one terminal)
 *   npm run check:supabase -w @zenith/api
 */
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config';

const config = loadConfig();
const API = process.env.CHECK_API_URL ?? `http://localhost:${config.port}/v1`;
const SB = config.supabaseUrl;
const KEY = config.supabaseServiceKey;
const email = `zenith-check-${Date.now()}@example.com`;
let userId: string | null = null;
let failures = 0;

const step = (ok: boolean, label: string, extra = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${extra})` : ''}`);
};

async function sb<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const res = await fetch(`${SB}${path}`, { ...init, headers: { apikey: KEY, 'Content-Type': 'application/json', ...init.headers } });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}

async function api<T>(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}

try {
  const health = await fetch(`${API.replace(/\/v1$/, '')}/health`).catch(() => null);
  step(!!health?.ok, `API is running at ${API}`);
  if (!health?.ok) throw new Error('Start the API first: npm run dev:api');

  const tables = await sb<unknown>('/rest/v1/habits?select=id&limit=1');
  step(tables.status === 200, 'Tables from supabase/schema.sql exist', tables.status === 200 ? '' : `status ${tables.status}`);

  const created = await sb<{ id: string }>('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, email_confirm: true }) });
  userId = created.body?.id ?? null;
  step(created.status === 200 && !!userId, 'Create temporary user (no email sent)');

  const link = await sb<{ email_otp?: string; properties?: { email_otp?: string } }>('/auth/v1/admin/generate_link', {
    method: 'POST',
    body: JSON.stringify({ type: 'magiclink', email }),
  });
  const code = link.body?.email_otp ?? link.body?.properties?.email_otp;
  step(!!code, 'Get a sign-in code from the admin API', code ? `${code.length} digits` : `status ${link.status}`);

  const signIn = await api<{ accessToken: string; refreshToken: string; isNewUser: boolean; user: { id: string } }>('POST', '/auth/email/verify', { email, code });
  step(signIn.status === 200 && signIn.body.user?.id === userId, 'Sign in through the API with that code', `status ${signIn.status}`);
  const token = signIn.body.accessToken;
  step(signIn.body.isNewUser === true, 'Profile row created on first sign-in');

  const patch = await api<{ user: { displayName: string; prefs: { stepGoal: number } } }>('PATCH', '/me', { displayName: 'Check', prefs: { stepGoal: 7000 } }, token);
  step(patch.status === 200 && patch.body.user.displayName === 'Check' && patch.body.user.prefs.stepGoal === 7000, 'Update name and goals');

  const habitId = randomUUID();
  const habit = {
    id: habitId, name: 'Check habit', category: 'mind', kind: 'check', target: 1, unit: null, increment: null,
    scheduleDays: 127, timeOfDay: 'anytime', reminderTime: null, sortOrder: 0, createdDay: '2026-11-24',
    archivedDay: null, updatedAt: Date.now(), deletedAt: null,
  };
  const entry = { id: `${habitId}:2026-11-24`, habitId, day: '2026-11-24', value: 1, source: 'manual', updatedAt: Date.now(), deletedAt: null };
  const push = await api<{ rejected: unknown[]; cursor: number }>('POST', '/sync', { cursor: 0, changes: { habits: [habit], entries: [entry], shieldEvents: [] } }, token);
  step(push.status === 200 && push.body.rejected?.length === 0, 'Sync: save a habit and an entry', `status ${push.status}`);

  const pull = await api<{ changes: { habits: { id: string }[]; entries: { id: string }[] } }>('POST', '/sync', { cursor: 0, changes: {} }, token);
  step(pull.body.changes?.habits?.some((h) => h.id === habitId) && pull.body.changes.entries.some((e) => e.id === entry.id), 'Sync: read them back (another device)');

  const refreshed = await api<{ accessToken: string }>('POST', '/auth/refresh', { refreshToken: signIn.body.refreshToken });
  step(refreshed.status === 200 && !!refreshed.body.accessToken, 'Refresh the session');

  const del = await api('DELETE', '/me', undefined, refreshed.body.accessToken ?? token);
  step(del.status === 204, 'Delete the account', del.status === 204 ? '' : `status ${del.status} ${JSON.stringify(del.body)}`);
  const left = await sb<unknown[]>(`/rest/v1/habits?user_id=eq.${userId}&select=id`);
  step(Array.isArray(left.body) && left.body.length === 0, 'All their data is gone');
  if (del.status === 204) userId = null;
} catch (e) {
  failures++;
  console.log(`FAIL  ${(e as Error).message}`);
} finally {
  if (userId) {
    await sb(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' });
    console.log('Cleaned up the temporary user.');
  }
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
