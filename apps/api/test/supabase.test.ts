import { describe, expect, it } from 'vitest';
import { CodeThrottle, ResendMailer, signInEmail, type Mailer } from '../src/backend/mailer';
import { SupabaseAuth, SupabaseClient, SupabaseData } from '../src/backend/supabase';
import { HttpError } from '../src/errors';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function fake(responses: { status: number; body?: unknown }[]) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const r = responses.shift() ?? { status: 200, body: {} };
    return new Response(r.body === undefined ? '' : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const URL_ = 'https://proj.supabase.co';
const noMail: Mailer = { sendSignInCode: async () => {} };
const session = { access_token: 'at', refresh_token: 'rt', expires_in: 3600, user: { id: 'u1', email: 'A@B.co', created_at: '2026-11-01T00:00:00Z', user_metadata: { full_name: 'Alex' } } };

describe('SupabaseAuth', () => {
  it('gets the code from the admin API (no Supabase email) and sends it with Resend', async () => {
    const { fn, calls } = fake([{ status: 200, body: { email_otp: '12345678' } }]);
    const sent: [string, string][] = [];
    const mailer: Mailer = { sendSignInCode: async (to, code) => void sent.push([to, code]) };
    expect(await new SupabaseAuth(new SupabaseClient(URL_, 'sb_secret_x', fn), URL_, mailer).sendEmailCode('a@b.co')).toEqual({ codeLength: 8 });
    expect(calls[0]).toMatchObject({ url: `${URL_}/auth/v1/admin/generate_link`, method: 'POST', body: { type: 'magiclink', email: 'a@b.co' } });
    expect(calls[0]!.headers.apikey).toBe('sb_secret_x');
    expect(sent).toEqual([['a@b.co', '12345678']]);
  });

  it('verifies a code and maps the session and user', async () => {
    const { fn, calls } = fake([{ status: 200, body: session }]);
    const res = await new SupabaseAuth(new SupabaseClient(URL_, 'k', fn), URL_, noMail).verifyEmailCode('a@b.co', '123456');
    expect(calls[0]!.body).toEqual({ type: 'email', email: 'a@b.co', token: '123456' });
    expect(res).toEqual({
      session: { accessToken: 'at', refreshToken: 'rt', expiresIn: 3600 },
      user: { id: 'u1', email: 'a@b.co', name: 'Alex', createdAt: '2026-11-01T00:00:00Z' },
    });
  });

  it('turns Supabase errors into clear messages', async () => {
    const auth = (s: number, body: unknown) => new SupabaseAuth(new SupabaseClient(URL_, 'k', fake([{ status: s, body }]).fn), URL_, noMail);
    await expect(auth(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' }).verifyEmailCode('a@b.co', '1')).rejects.toMatchObject({ status: 400, code: 'invalid_code' });
    await expect(auth(429, { error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' }).sendEmailCode('a@b.co')).rejects.toMatchObject({
      status: 429,
      code: 'email_limit',
      detail: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    await expect(auth(400, { error_code: 'email_address_not_authorized', msg: 'not authorized' }).sendEmailCode('a@b.co')).rejects.toMatchObject({ status: 403, code: 'email_not_allowed' });
    await expect(auth(400, { error_code: 'email_address_invalid', msg: 'invalid' }).sendEmailCode('a@b.co')).rejects.toMatchObject({ status: 400, code: 'invalid_email' });
    await expect(auth(500, { msg: 'Error sending magic link email' }).sendEmailCode('a@b.co')).rejects.toMatchObject({ status: 503, code: 'email_unavailable', detail: { status: 500 } });
    await expect(auth(400, { error_code: 'refresh_token_not_found' }).refresh('x')).rejects.toMatchObject({ status: 401 });
    await expect(auth(401, { msg: 'invalid JWT' }).getUser('x')).rejects.toBeInstanceOf(HttpError);
  });

  it('caches validated tokens briefly', async () => {
    const { fn, calls } = fake([{ status: 200, body: session.user }]);
    const auth = new SupabaseAuth(new SupabaseClient(URL_, 'k', fn), URL_, noMail);
    await auth.getUser('token-1');
    await auth.getUser('token-1');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.headers.Authorization).toBe('Bearer token-1');
  });

  it('reads enabled providers from Supabase settings', async () => {
    const { fn } = fake([{ status: 200, body: { external: { email: true, google: false, apple: false } } }]);
    expect(await new SupabaseAuth(new SupabaseClient(URL_, 'k', fn), URL_, noMail).providers()).toEqual({ email: true, google: false, apple: false });
  });

  it('reports an unreachable Supabase as 503', async () => {
    const down = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    await expect(new SupabaseAuth(new SupabaseClient(URL_, 'k', down), URL_, noMail).sendEmailCode('a@b.co')).rejects.toMatchObject({ status: 503 });
  });
});

describe('SupabaseData', () => {
  it('calls the sync functions over the REST API', async () => {
    const { fn, calls } = fake([{ status: 200, body: [] }, { status: 200, body: { habits: [], entries: [], shieldEvents: [] } }]);
    const data = new SupabaseData(new SupabaseClient(URL_, 'k', fn));
    await data.push('u1', { habits: [], entries: [], shieldEvents: [] });
    await data.pull('u1', 42, 500);
    expect(calls[0]).toMatchObject({ url: `${URL_}/rest/v1/rpc/zenith_sync_push`, body: { p_user: 'u1', p_habits: [], p_entries: [], p_shields: [] } });
    expect(calls[1]).toMatchObject({ url: `${URL_}/rest/v1/rpc/zenith_sync_pull`, body: { p_user: 'u1', p_cursor: 42, p_limit: 500 } });
  });

  it('creates a profile only once', async () => {
    const row = { display_name: null, prefs: {}, created_at: '2026-11-01T00:00:00Z' };
    const { fn, calls } = fake([{ status: 201, body: [] }, { status: 200, body: [row] }]);
    const res = await new SupabaseData(new SupabaseClient(URL_, 'k', fn)).ensureProfile('u1', null);
    expect(res.isNew).toBe(false);
    expect(calls[0]!.headers.Prefer).toBe('resolution=ignore-duplicates,return=representation');
  });
});

describe('ResendMailer', () => {
  it('sends the code from the configured address', async () => {
    const { fn, calls } = fake([{ status: 200, body: { id: 'em_1' } }]);
    await new ResendMailer('re_key', 'Zenith <login@send.example.org>', fn).sendSignInCode('a@b.co', '12345678');
    expect(calls[0]).toMatchObject({ url: 'https://api.resend.com/emails', method: 'POST' });
    expect(calls[0]!.headers.Authorization).toBe('Bearer re_key');
    expect(calls[0]!.body).toMatchObject({ from: 'Zenith <login@send.example.org>', to: ['a@b.co'], subject: '12345678 is your Zenith sign-in code' });
  });

  it('reports Resend failures with a clear message and keeps the details for the log', async () => {
    const { fn } = fake([{ status: 403, body: { name: 'validation_error', message: 'The send.example.org domain is not verified.' } }]);
    await expect(new ResendMailer('re_key', 'x@send.example.org', fn).sendSignInCode('a@b.co', '1')).rejects.toMatchObject({
      status: 503,
      code: 'email_unavailable',
      detail: { status: 403, message: 'Resend: The send.example.org domain is not verified.' },
    });
  });

  it('escapes the code in the HTML email', () => {
    expect(signInEmail('<b>').html).not.toContain('<b>');
  });
});

describe('CodeThrottle', () => {
  it('allows one code per minute and five per 15 minutes per address', () => {
    let t = 0;
    const th = new CodeThrottle(60_000, 15 * 60_000, 5, () => t);
    th.take('a@b.co');
    expect(() => th.take('a@b.co')).toThrow(/in 60 seconds/);
    th.take('other@b.co');
    for (let i = 0; i < 4; i++) {
      t += 61_000;
      th.take('a@b.co');
    }
    t += 61_000;
    expect(() => th.take('a@b.co')).toThrow(/15 minutes/);
    t += 15 * 60_000;
    expect(() => th.take('a@b.co')).not.toThrow();
  });
});
