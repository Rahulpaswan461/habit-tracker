import type { SyncRequest, UserPrefs } from '@zenith/core';
import { HttpError, unauthorized } from '../errors';
import { CodeThrottle, type Mailer } from './mailer';
import type { AuthBackend, AuthUser, DataStore, Profile, Pulled, Rejected, Session } from './types';

export class SupabaseError extends Error {
  constructor(
    public status: number,
    public code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Minimal Supabase HTTP client. The server's secret key goes only in the `apikey`
 * header; user calls add the user's access token as the Bearer token.
 */
export class SupabaseClient {
  constructor(
    private url: string,
    private key: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async call<T>(path: string, opts: { method?: string; body?: unknown; userToken?: string; headers?: Record<string, string> } = {}): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.url}${path}`, {
        method: opts.method ?? 'GET',
        headers: {
          apikey: this.key,
          'Content-Type': 'application/json',
          ...(opts.userToken ? { Authorization: `Bearer ${opts.userToken}` } : {}),
          ...opts.headers,
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new HttpError(503, 'supabase_unreachable', 'The service is unreachable right now. Try again shortly.');
    }
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      const message = String(json?.msg ?? json?.message ?? json?.error_description ?? json?.error ?? (text || res.statusText));
      throw new SupabaseError(res.status, (json?.error_code ?? json?.code) as string | undefined, message);
    }
    return json as T;
  }
}

interface SbUser {
  id: string;
  email?: string | null;
  created_at: string;
  user_metadata?: { full_name?: string; name?: string };
}
interface SbSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: SbUser;
}

const toUser = (u: SbUser): AuthUser => ({
  id: u.id,
  email: u.email?.toLowerCase() ?? null,
  name: u.user_metadata?.full_name ?? u.user_metadata?.name ?? null,
  createdAt: u.created_at,
});
const toSession = (s: SbSession): Session => ({ accessToken: s.access_token, refreshToken: s.refresh_token, expiresIn: s.expires_in });

/** Turn Supabase Auth errors into messages a person can act on. */
/** Supabase Auth error codes → what the person should know and do. */
const AUTH_ERRORS: Record<string, [number, string, string]> = {
  // Supabase's built-in mailer allows only a few emails per hour per project.
  over_email_send_rate_limit: [429, 'email_limit', 'Too many sign-in emails were sent recently. Try again in an hour, or use a code you already received.'],
  over_request_rate_limit: [429, 'rate_limited', 'Too many attempts. Wait a few minutes and try again.'],
  // Built-in mailer only delivers to the Supabase project's own team members.
  email_address_not_authorized: [403, 'email_not_allowed', 'This email address cannot receive sign-in codes yet. The app owner needs to finish email setup.'],
  email_address_invalid: [400, 'invalid_email', 'That email address cannot receive email. Check it for typos.'],
  signup_disabled: [403, 'signup_disabled', 'New sign-ups are turned off.'],
  otp_disabled: [403, 'signup_disabled', 'New sign-ups are turned off.'],
  otp_expired: [400, 'invalid_code', 'That code is wrong or has expired. Request a new one.'],
  user_banned: [403, 'user_banned', 'This account is blocked.'],
};

function authError(e: unknown, fallback: HttpError): never {
  if (e instanceof SupabaseError) {
    const detail = { status: e.status, code: e.code, message: e.message };
    const known = e.code ? AUTH_ERRORS[e.code] : undefined;
    if (known) throw new HttpError(known[0], known[1], known[2], detail);
    if (e.status === 429) throw new HttpError(429, 'rate_limited', 'Too many attempts. Wait a few minutes and try again.', detail);
    throw new HttpError(fallback.status, fallback.code, fallback.message, detail);
  }
  if (e instanceof HttpError) throw e;
  throw fallback;
}

export class SupabaseAuth implements AuthBackend {
  /** Short cache of validated tokens so each request doesn't need a round trip. */
  private cache = new Map<string, { user: AuthUser; until: number }>();

  constructor(
    private sb: SupabaseClient,
    private baseUrl: string,
    private mailer: Mailer,
    private throttle = new CodeThrottle(),
  ) {}

  /**
   * Supabase creates the code (and the account, for a new email) through its admin API,
   * which sends nothing. We deliver the code ourselves with Resend.
   */
  async sendEmailCode(email: string) {
    this.throttle.take(email);
    const code = await this.mintCode(email);
    await this.mailer.sendSignInCode(email, code);
    return { codeLength: code.length };
  }

  async signInWithoutEmail(email: string) {
    return this.verifyEmailCode(email, await this.mintCode(email));
  }

  /** A one-time code from Supabase (creates the user if needed). Supabase sends no email for it. */
  private async mintCode(email: string): Promise<string> {
    let code: string | undefined;
    try {
      const link = await this.sb.call<{ email_otp?: string; properties?: { email_otp?: string } }>('/auth/v1/admin/generate_link', {
        method: 'POST',
        body: { type: 'magiclink', email },
      });
      code = link.email_otp ?? link.properties?.email_otp;
    } catch (e) {
      authError(e, new HttpError(503, 'email_unavailable', 'We could not send the email right now. Try again in a minute.'));
    }
    if (!code) throw new HttpError(503, 'email_unavailable', 'We could not send the email right now. Try again in a minute.', { status: 0, message: 'Supabase returned no code' });
    return code;
  }

  async verifyEmailCode(email: string, code: string) {
    try {
      const s = await this.sb.call<SbSession>('/auth/v1/verify', { method: 'POST', body: { type: 'email', email, token: code } });
      return { session: toSession(s), user: toUser(s.user) };
    } catch (e) {
      authError(e, new HttpError(400, 'invalid_code', 'That code is wrong or has expired. Request a new one.'));
    }
  }

  async signInWithIdToken(provider: 'apple', idToken: string) {
    try {
      const s = await this.sb.call<SbSession>('/auth/v1/token?grant_type=id_token', { method: 'POST', body: { provider, id_token: idToken } });
      return { session: toSession(s), user: toUser(s.user) };
    } catch (e) {
      authError(e, unauthorized('Apple sign-in could not be verified.'));
    }
  }

  async refresh(refreshToken: string) {
    try {
      return toSession(await this.sb.call<SbSession>('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: refreshToken } }));
    } catch (e) {
      authError(e, unauthorized());
    }
  }

  async getUser(accessToken: string) {
    const hit = this.cache.get(accessToken);
    if (hit && hit.until > Date.now()) return hit.user;
    try {
      const user = toUser(await this.sb.call<SbUser>('/auth/v1/user', { userToken: accessToken }));
      if (this.cache.size > 2000) this.cache.clear();
      this.cache.set(accessToken, { user, until: Date.now() + 60_000 });
      return user;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw unauthorized();
    }
  }

  async signOut(accessToken: string) {
    this.cache.delete(accessToken);
    await this.sb.call('/auth/v1/logout', { method: 'POST', userToken: accessToken }).catch(() => {});
  }

  async deleteUser(userId: string) {
    for (const [token, v] of this.cache) if (v.user.id === userId) this.cache.delete(token);
    await this.sb.call(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  }

  oauthUrl(provider: 'google' | 'apple', redirectTo: string) {
    return `${this.baseUrl}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(redirectTo)}`;
  }

  async providers() {
    const s = await this.sb.call<{ external: Record<string, boolean> }>('/auth/v1/settings');
    return { email: !!s.external.email, google: !!s.external.google, apple: !!s.external.apple };
  }
}

interface ProfileRow {
  display_name: string | null;
  prefs: Partial<UserPrefs> | null;
  created_at: string;
}
const toProfile = (r: ProfileRow): Profile => ({ displayName: r.display_name, prefs: r.prefs ?? {}, createdAt: r.created_at });

/** Data access through Supabase's REST API (PostgREST) with the server's secret key. */
export class SupabaseData implements DataStore {
  constructor(private sb: SupabaseClient) {}

  async getProfile(userId: string) {
    const rows = await this.sb.call<ProfileRow[]>(`/rest/v1/profiles?id=eq.${userId}&select=display_name,prefs,created_at`);
    return rows[0] ? toProfile(rows[0]) : null;
  }

  async ensureProfile(userId: string, displayName: string | null) {
    const inserted = await this.sb.call<ProfileRow[]>('/rest/v1/profiles?on_conflict=id&select=display_name,prefs,created_at', {
      method: 'POST',
      body: { id: userId, display_name: displayName },
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    });
    if (inserted[0]) return { profile: toProfile(inserted[0]), isNew: true };
    const existing = await this.getProfile(userId);
    if (!existing) throw new Error('profile missing after upsert');
    return { profile: existing, isNew: false };
  }

  async updateProfile(userId: string, patch: { displayName?: string | null; prefs?: Partial<UserPrefs> }) {
    const body: Record<string, unknown> = {};
    if (patch.displayName !== undefined) body.display_name = patch.displayName;
    if (patch.prefs !== undefined) body.prefs = patch.prefs;
    const rows = await this.sb.call<ProfileRow[]>(`/rest/v1/profiles?id=eq.${userId}&select=display_name,prefs,created_at`, {
      method: 'PATCH',
      body,
      headers: { Prefer: 'return=representation' },
    });
    if (!rows[0]) throw new Error('profile not found');
    return toProfile(rows[0]);
  }

  async push(userId: string, changes: SyncRequest['changes']) {
    return this.sb.call<Rejected[]>('/rest/v1/rpc/zenith_sync_push', {
      method: 'POST',
      body: { p_user: userId, p_habits: changes.habits, p_entries: changes.entries, p_shields: changes.shieldEvents },
    });
  }

  async pull(userId: string, cursor: number, limit: number) {
    return this.sb.call<Pulled>('/rest/v1/rpc/zenith_sync_pull', { method: 'POST', body: { p_user: userId, p_cursor: cursor, p_limit: limit } });
  }
}
