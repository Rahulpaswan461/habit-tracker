import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import type { AuthBackend, AuthUser, Session } from '../../src/backend/types';
import { HttpError, unauthorized } from '../../src/errors';

/** In-memory stand-in for Supabase Auth. New users are also written to auth.users for FKs. */
export class FakeAuth implements AuthBackend {
  codes = new Map<string, string>();
  usersByEmail = new Map<string, AuthUser>();
  tokens = new Map<string, AuthUser>();
  refreshTokens = new Map<string, AuthUser>();
  deleted: string[] = [];
  enabled = { email: true, google: true, apple: false };

  constructor(private db: PGlite) {}

  private async session(user: AuthUser): Promise<Session> {
    const accessToken = `at-${randomUUID()}`;
    const refreshToken = `rt-${randomUUID()}`;
    this.tokens.set(accessToken, user);
    this.refreshTokens.set(refreshToken, user);
    return { accessToken, refreshToken, expiresIn: 3600 };
  }

  async createUser(email: string, name: string | null = null): Promise<AuthUser> {
    const existing = this.usersByEmail.get(email);
    if (existing) return existing;
    const user = { id: randomUUID(), email, name, createdAt: new Date().toISOString() };
    await this.db.query('insert into auth.users (id, email) values ($1, $2)', [user.id, email]);
    this.usersByEmail.set(email, user);
    return user;
  }

  async sendEmailCode(email: string) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.codes.set(email, code);
    return { codeLength: code.length };
  }

  async verifyEmailCode(email: string, code: string) {
    if (this.codes.get(email) !== code) throw new HttpError(400, 'invalid_code', 'That code is wrong or has expired. Request a new one.');
    this.codes.delete(email);
    const user = await this.createUser(email);
    return { session: await this.session(user), user };
  }

  async signInWithoutEmail(email: string) {
    const user = await this.createUser(email);
    return { session: await this.session(user), user };
  }

  async signInWithIdToken(_provider: 'apple', idToken: string) {
    if (idToken.startsWith('bad')) throw unauthorized('Apple sign-in could not be verified.');
    const user = await this.createUser(`${idToken}@privaterelay.appleid.com`, 'Apple Person');
    return { session: await this.session(user), user };
  }

  async refresh(refreshToken: string) {
    const user = this.refreshTokens.get(refreshToken);
    if (!user) throw unauthorized();
    this.refreshTokens.delete(refreshToken);
    return this.session(user);
  }

  async getUser(accessToken: string) {
    const user = this.tokens.get(accessToken);
    if (!user) throw unauthorized();
    return user;
  }

  async signOut(accessToken: string) {
    this.tokens.delete(accessToken);
  }

  async deleteUser(userId: string) {
    this.deleted.push(userId);
    await this.db.query('delete from auth.users where id = $1', [userId]);
    for (const [k, u] of this.tokens) if (u.id === userId) this.tokens.delete(k);
    for (const [k, u] of this.usersByEmail) if (u.id === userId) this.usersByEmail.delete(k);
  }

  oauthUrl(provider: 'google' | 'apple', redirectTo: string) {
    return `https://test.supabase.co/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(redirectTo)}`;
  }

  async providers() {
    return this.enabled;
  }
}
