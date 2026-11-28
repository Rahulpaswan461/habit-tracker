import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { FakeAuth } from './support/fakeAuth';
import { openTestDb, PgliteStore } from './support/pgliteStore';

let app: FastifyInstance;
let db: PGlite;
let auth: FakeAuth;

beforeAll(async () => {
  db = await openTestDb();
  auth = new FakeAuth(db);
  app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), auth, data: new PgliteStore(db), logger: false });
});
afterAll(async () => {
  await app.close();
  await db.close();
});

let ip = 1;
const post = (url: string, payload: unknown, token?: string, remoteAddress = '10.0.0.1') =>
  app.inject({ method: 'POST', url, payload: payload as object, remoteAddress, headers: token ? { authorization: `Bearer ${token}` } : {} });

/** Each sign-in uses its own client IP so per-IP auth limits don't interfere. */
async function signIn(email: string) {
  const addr = `10.1.${Math.floor(ip / 250)}.${ip++ % 250}`;
  const started = await post('/v1/auth/email/start', { email }, undefined, addr);
  expect(started.statusCode).toBe(200);
  expect(started.json()).toEqual({ codeLength: 6 });
  const res = await post('/v1/auth/email/verify', { email: email.trim().toLowerCase(), code: auth.codes.get(email.trim().toLowerCase()) }, undefined, addr);
  expect(res.statusCode).toBe(200);
  return res.json() as { accessToken: string; refreshToken: string; user: { id: string; displayName: string | null }; isNewUser: boolean };
}

const habit = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  name: 'Read',
  category: 'mind',
  kind: 'check',
  target: 1,
  unit: null,
  increment: null,
  scheduleDays: 127,
  timeOfDay: 'anytime',
  reminderTime: null,
  sortOrder: 0,
  createdDay: '2026-11-01',
  archivedDay: null,
  updatedAt: 1000,
  deletedAt: null,
  ...over,
});
const entryFor = (h: { id: string }, day = '2026-11-20', over: Record<string, unknown> = {}) => ({
  id: `${h.id}:${day}`,
  habitId: h.id,
  day,
  value: 1,
  source: 'manual',
  updatedAt: 1000,
  deletedAt: null,
  ...over,
});

describe('sign-in through Supabase Auth', () => {
  it('creates a profile on first sign-in and reuses it next time', async () => {
    const first = await signIn('Alex@Example.com');
    expect(first.isNewUser).toBe(true);
    const second = await signIn('alex@example.com');
    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);
  });

  it('rejects a wrong code with a clear message', async () => {
    await post('/v1/auth/email/start', { email: 'wrong@example.com' }, undefined, '10.2.0.1');
    const res = await post('/v1/auth/email/verify', { email: 'wrong@example.com', code: '000000' }, undefined, '10.2.0.1');
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_code');
  });

  it('rate limits code verification per IP', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await post('/v1/auth/email/verify', { email: 'limit@example.com', code: '123456' }, undefined, '10.9.9.9')).statusCode);
    expect(statuses[10]).toBe(429);
  });

  it('validates input', async () => {
    const res = await post('/v1/auth/email/start', { email: 'not-an-email' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_error');
  });

  it('refreshes a session and rejects unknown refresh tokens', async () => {
    const s = await signIn('refresh@example.com');
    const ok = await post('/v1/auth/refresh', { refreshToken: s.refreshToken }, undefined, '10.3.0.1');
    expect(ok.statusCode).toBe(200);
    expect(ok.json().accessToken).toBeTruthy();
    expect((await post('/v1/auth/refresh', { refreshToken: 'rt-unknown' }, undefined, '10.3.0.1')).statusCode).toBe(401);
  });

  it('signs out (the access token stops working)', async () => {
    const s = await signIn('logout@example.com');
    expect((await post('/v1/auth/logout', {}, s.accessToken)).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${s.accessToken}` } })).statusCode).toBe(401);
  });

  it('signs in with Apple and keeps the provider name', async () => {
    const res = await post('/v1/auth/apple', { identityToken: 'apple-token-123' }, undefined, '10.4.0.1');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.displayName).toBe('Apple Person');
    expect((await post('/v1/auth/apple', { identityToken: 'bad-token-xyz' }, undefined, '10.4.0.1')).statusCode).toBe(401);
  });

  it('builds a Google sign-in URL only for allowed redirects and enabled providers', async () => {
    const ok = await post('/v1/auth/oauth/url', { provider: 'google', redirectTo: 'exp://192.168.1.5:8081/--/auth/callback' }, undefined, '10.5.0.1');
    expect(ok.statusCode).toBe(200);
    expect(ok.json().url).toContain('provider=google');
    expect((await post('/v1/auth/oauth/url', { provider: 'google', redirectTo: 'https://evil.example/steal' }, undefined, '10.5.0.1')).statusCode).toBe(400);
    const disabled = await post('/v1/auth/oauth/url', { provider: 'apple', redirectTo: 'zenith://auth/callback' }, undefined, '10.5.0.1');
    expect(disabled.json().error.code).toBe('provider_disabled');
  });

  it('finishes a browser sign-in by validating the returned session', async () => {
    const s = await signIn('google@example.com');
    const res = await post('/v1/auth/oauth', { accessToken: s.accessToken, refreshToken: s.refreshToken }, undefined, '10.6.0.1');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.id).toBe(s.user.id);
    expect((await post('/v1/auth/oauth', { accessToken: 'at-not-a-real-token-123456', refreshToken: 'rt-x123' }, undefined, '10.6.0.1')).statusCode).toBe(401);
  });

  it('reports which providers are on', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/auth/providers' });
    expect(res.json()).toEqual({ email: true, google: true, apple: false });
  });
});

describe('me', () => {
  it('requires a valid access token', async () => {
    expect((await app.inject({ method: 'GET', url: '/v1/me' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: 'Bearer nope' } })).statusCode).toBe(401);
  });

  it('updates name and merges prefs', async () => {
    const s = await signIn('prefs@example.com');
    const res = await app.inject({
      method: 'PATCH',
      url: '/v1/me',
      headers: { authorization: `Bearer ${s.accessToken}` },
      payload: { displayName: 'Alex', prefs: { stepGoal: 8000 } },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ displayName: 'Alex', email: 'prefs@example.com', prefs: { stepGoal: 8000, activeMinutesGoal: 60 } });
    const again = await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${s.accessToken}` } });
    expect(again.json().user.prefs.stepGoal).toBe(8000);
  });
});

describe('sync (runs the real supabase/schema.sql functions)', () => {
  it('pushes, pulls on another device, and applies last write wins', async () => {
    const s = await signIn('sync@example.com');
    const h = habit();
    const entry = entryFor(h);
    const push = await post('/v1/sync', { cursor: 0, changes: { habits: [h], entries: [entry], shieldEvents: [] } }, s.accessToken);
    expect(push.statusCode).toBe(200);
    expect(push.json().rejected).toEqual([]);
    const cursor = push.json().cursor as number;

    const pull = (await post('/v1/sync', { cursor: 0, changes: {} }, s.accessToken)).json();
    expect(pull.changes.habits).toEqual([h]);
    expect(pull.changes.entries).toEqual([entry]);

    await post('/v1/sync', { cursor, changes: { habits: [{ ...h, name: 'Stale', updatedAt: 500 }] } }, s.accessToken);
    await post('/v1/sync', { cursor, changes: { habits: [{ ...h, name: 'Deep Reading', updatedAt: 2000 }] } }, s.accessToken);
    const after = (await post('/v1/sync', { cursor, changes: {} }, s.accessToken)).json();
    expect(after.changes.habits.map((x: { name: string }) => x.name)).toEqual(['Deep Reading']);
  });

  it("rejects writes to another user's rows", async () => {
    const a = await signIn('owner-a@example.com');
    const b = await signIn('owner-b@example.com');
    const h = habit();
    await post('/v1/sync', { cursor: 0, changes: { habits: [h] } }, a.accessToken);

    const hijack = await post('/v1/sync', { cursor: 0, changes: { habits: [{ ...h, name: 'Hijacked', updatedAt: 9999 }], entries: [entryFor(h)] } }, b.accessToken);
    expect(hijack.json().rejected).toEqual([
      { table: 'habits', id: h.id, reason: 'not_owner' },
      { table: 'entries', id: `${h.id}:2026-11-20`, reason: 'unknown_habit' },
    ]);
    expect(hijack.json().changes.habits).toEqual([]);
    const own = (await post('/v1/sync', { cursor: 0, changes: {} }, a.accessToken)).json();
    expect(own.changes.habits[0].name).toBe('Read');
  });

  it('syncs shield events', async () => {
    const s = await signIn('shield@example.com');
    const shield = { id: randomUUID(), day: '2026-11-19', createdAt: 5, updatedAt: 5, deletedAt: null };
    await post('/v1/sync', { cursor: 0, changes: { shieldEvents: [shield] } }, s.accessToken);
    const pull = (await post('/v1/sync', { cursor: 0, changes: {} }, s.accessToken)).json();
    expect(pull.changes.shieldEvents).toEqual([shield]);
  });

  it('rejects malformed entries', async () => {
    const s = await signIn('malformed@example.com');
    const res = await post('/v1/sync', { cursor: 0, changes: { entries: [{ ...entryFor(habit()), id: 'wrong' }] } }, s.accessToken);
    expect(res.statusCode).toBe(400);
  });

  it('pages large pulls with hasMore', async () => {
    const s = await signIn('paging@example.com');
    await post('/v1/sync', { cursor: 0, changes: { habits: Array.from({ length: 500 }, (_, i) => habit({ sortOrder: i })) } }, s.accessToken);
    await post('/v1/sync', { cursor: 0, changes: { habits: [habit()] } }, s.accessToken);
    const page1 = (await post('/v1/sync', { cursor: 0, changes: {} }, s.accessToken)).json();
    expect(page1.hasMore).toBe(true);
    expect(page1.changes.habits).toHaveLength(500);
    const page2 = (await post('/v1/sync', { cursor: page1.cursor, changes: {} }, s.accessToken)).json();
    expect(page2.hasMore).toBe(false);
    expect(page2.changes.habits).toHaveLength(1);
  });
});

describe('requests without a body', () => {
  it('accepts Content-Type: application/json with an empty body (logout, delete)', async () => {
    const s = await signIn('emptybody@example.com');
    const out = await app.inject({ method: 'POST', url: '/v1/auth/logout', headers: { authorization: `Bearer ${s.accessToken}`, 'content-type': 'application/json' } });
    expect(out.statusCode).toBe(204);
  });

  it('rejects invalid JSON with 400', async () => {
    const res = await app.inject({ method: 'POST', url: '/v1/auth/email/start', headers: { 'content-type': 'application/json' }, payload: '{not json' });
    expect(res.statusCode).toBe(400);
  });
});

describe('account deletion', () => {
  it('deletes the Supabase user and the database cascades to all their data', async () => {
    const s = await signIn('delete@example.com');
    await post('/v1/sync', { cursor: 0, changes: { habits: [habit()] } }, s.accessToken);
    const del = await app.inject({ method: 'DELETE', url: '/v1/me', headers: { authorization: `Bearer ${s.accessToken}`, 'content-type': 'application/json' } });
    expect(del.statusCode).toBe(204);
    expect(auth.deleted).toContain(s.user.id);
    const left = await db.query<{ n: number }>(
      'select (select count(*) from habits where user_id = $1) + (select count(*) from profiles where id = $1) as n',
      [s.user.id],
    );
    expect(Number(left.rows[0]!.n)).toBe(0);
  });
});

describe('public pages (store links)', () => {
  it('serves the privacy policy as HTML', async () => {
    const res = await app.inject({ method: 'GET', url: '/privacy' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('Privacy policy');
    expect(res.body).toContain('href="/delete-account"');
  });

  it('serves the account deletion page and its script', async () => {
    const page = await app.inject({ method: 'GET', url: '/delete-account' });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('<script src="/delete-account.js">');
    const js = await app.inject({ method: 'GET', url: '/delete-account.js' });
    expect(js.statusCode).toBe(200);
    expect(js.headers['content-type']).toContain('javascript');
    expect(js.body).toContain("call('DELETE', '/me'");
  });

  it('shows the support email only when it is set', async () => {
    const withEmail = await buildApp({ config: loadConfig({ NODE_ENV: 'test', SUPPORT_EMAIL: 'help@zenith.test' }), auth, data: new PgliteStore(db), logger: false });
    const res = await withEmail.inject({ method: 'GET', url: '/privacy' });
    expect(res.body).toContain('mailto:help@zenith.test');
    await withEmail.close();
    const plain = await app.inject({ method: 'GET', url: '/privacy' });
    expect(plain.body).not.toContain('mailto:');
  });
});

describe('store review account', () => {
  const REVIEW = { REVIEW_EMAIL: 'Review@Zenith.test', REVIEW_CODE: '246810' };
  let reviewApp: FastifyInstance;
  beforeAll(async () => {
    reviewApp = await buildApp({ config: loadConfig({ NODE_ENV: 'test', ...REVIEW }), auth, data: new PgliteStore(db), logger: false });
  });
  afterAll(async () => {
    await reviewApp.close();
  });
  const send = (url: string, payload: object) => reviewApp.inject({ method: 'POST', url, payload, remoteAddress: '10.9.0.1' });

  it('signs in with the fixed code and sends no email', async () => {
    const started = await send('/v1/auth/email/start', { email: 'review@zenith.test' });
    expect(started.json()).toEqual({ codeLength: 6 });
    expect(auth.codes.has('review@zenith.test')).toBe(false);
    const res = await send('/v1/auth/email/verify', { email: 'review@zenith.test', code: '246810' });
    expect(res.statusCode).toBe(200);
    expect(res.json().accessToken).toBeTruthy();
  });

  it('rejects a wrong code for the review account', async () => {
    const res = await send('/v1/auth/email/verify', { email: 'review@zenith.test', code: '135790' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_code');
  });

  it('does not let the fixed code work for anyone else', async () => {
    await send('/v1/auth/email/start', { email: 'someone@zenith.test' });
    const res = await send('/v1/auth/email/verify', { email: 'someone@zenith.test', code: '246810' });
    expect(res.statusCode).toBe(400);
  });

  it('checks the settings at startup', () => {
    const base = { NODE_ENV: 'production', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_x', RESEND_API_KEY: 're_x', EMAIL_FROM: 'Zenith <a@b.co>' };
    expect(() => loadConfig({ ...base, REVIEW_EMAIL: 'r@b.co' })).toThrow('both');
    expect(() => loadConfig({ ...base, REVIEW_EMAIL: 'r@b.co', REVIEW_CODE: '12' })).toThrow('6 to 10 digits');
    expect(loadConfig({ ...base, REVIEW_EMAIL: ' R@B.co ', REVIEW_CODE: '246810' }).review).toEqual({ email: 'r@b.co', code: '246810' });
    expect(loadConfig(base).review).toBeUndefined();
    expect(loadConfig({ ...base, REVIEW_EMAIL: '"Review@b.co"', REVIEW_CODE: "'246810' " }).review).toEqual({ email: 'review@b.co', code: '246810' });
  });
});
