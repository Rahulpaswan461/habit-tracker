import type { SyncRequest, UserPrefs } from '@zenith/core';

/** A Supabase Auth session handed to the app. */
export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthUser {
  id: string;
  email: string | null;
  /** Name from the sign-in provider (Google / Apple), if any. */
  name: string | null;
  createdAt: string;
}

/** Everything the API needs from Supabase Auth. */
export interface AuthBackend {
  /** Sends a sign-in code; returns how many digits it has (set in Supabase). */
  sendEmailCode(email: string): Promise<{ codeLength: number }>;
  verifyEmailCode(email: string, code: string): Promise<{ session: Session; user: AuthUser }>;
  /** Sign in (creating the account if needed) without sending an email. Only for the store review account. */
  signInWithoutEmail(email: string): Promise<{ session: Session; user: AuthUser }>;
  signInWithIdToken(provider: 'apple', idToken: string): Promise<{ session: Session; user: AuthUser }>;
  refresh(refreshToken: string): Promise<Session>;
  /** Validate an access token; throws 401 when invalid or expired. */
  getUser(accessToken: string): Promise<AuthUser>;
  signOut(accessToken: string): Promise<void>;
  deleteUser(userId: string): Promise<void>;
  oauthUrl(provider: 'google' | 'apple', redirectTo: string): string;
  providers(): Promise<{ email: boolean; google: boolean; apple: boolean }>;
}

export interface Profile {
  displayName: string | null;
  prefs: Partial<UserPrefs>;
  createdAt: string;
}

export interface Rejected {
  table: 'habits' | 'entries' | 'shieldEvents';
  id: string;
  reason: 'not_owner' | 'unknown_habit';
}

export type PulledRow = Record<string, unknown> & { serverSeq: number };
export interface Pulled {
  habits: PulledRow[];
  entries: PulledRow[];
  shieldEvents: PulledRow[];
}

/** Everything the API needs from the database (through the Supabase Data API). */
export interface DataStore {
  ensureProfile(userId: string, displayName: string | null): Promise<{ profile: Profile; isNew: boolean }>;
  getProfile(userId: string): Promise<Profile | null>;
  updateProfile(userId: string, patch: { displayName?: string | null; prefs?: Partial<UserPrefs> }): Promise<Profile>;
  push(userId: string, changes: SyncRequest['changes']): Promise<Rejected[]>;
  pull(userId: string, cursor: number, limit: number): Promise<Pulled>;
}
