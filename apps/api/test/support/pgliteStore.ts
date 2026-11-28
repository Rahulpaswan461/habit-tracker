import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { SyncRequest, UserPrefs } from '@zenith/core';
import type { DataStore, Profile, Pulled, Rejected } from '../../src/backend/types';

const SCHEMA = readFileSync(fileURLToPath(new URL('../../../../supabase/schema.sql', import.meta.url)), 'utf8');

/** Postgres in memory with Supabase's auth.users and roles stubbed, running the real schema.sql. */
export async function openTestDb() {
  const db = new PGlite();
  await db.exec(`
    create schema if not exists auth;
    create table auth.users (id uuid primary key, email text);
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
    end $$;
  `);
  await db.exec(SCHEMA);
  // Re-running must be safe (the setup guide says so).
  await db.exec(SCHEMA);
  return db;
}

interface ProfileRow {
  display_name: string | null;
  prefs: Partial<UserPrefs> | null;
  created_at: Date | string;
}
const toProfile = (r: ProfileRow): Profile => ({
  displayName: r.display_name,
  prefs: r.prefs ?? {},
  createdAt: new Date(r.created_at).toISOString(),
});

/** DataStore backed by the same SQL functions Supabase runs. */
export class PgliteStore implements DataStore {
  constructor(public db: PGlite) {}

  async getProfile(userId: string) {
    const r = await this.db.query<ProfileRow>('select display_name, prefs, created_at from profiles where id = $1', [userId]);
    return r.rows[0] ? toProfile(r.rows[0]) : null;
  }

  async ensureProfile(userId: string, displayName: string | null) {
    const r = await this.db.query<ProfileRow>(
      'insert into profiles (id, display_name) values ($1, $2) on conflict (id) do nothing returning display_name, prefs, created_at',
      [userId, displayName],
    );
    if (r.rows[0]) return { profile: toProfile(r.rows[0]), isNew: true };
    return { profile: (await this.getProfile(userId))!, isNew: false };
  }

  async updateProfile(userId: string, patch: { displayName?: string | null; prefs?: Partial<UserPrefs> }) {
    const current = (await this.getProfile(userId))!;
    const r = await this.db.query<ProfileRow>(
      'update profiles set display_name = $2, prefs = $3 where id = $1 returning display_name, prefs, created_at',
      [userId, patch.displayName !== undefined ? patch.displayName : current.displayName, JSON.stringify(patch.prefs ?? current.prefs)],
    );
    return toProfile(r.rows[0]!);
  }

  async push(userId: string, changes: SyncRequest['changes']) {
    const r = await this.db.query<{ r: Rejected[] }>('select zenith_sync_push($1, $2, $3, $4) as r', [
      userId,
      JSON.stringify(changes.habits),
      JSON.stringify(changes.entries),
      JSON.stringify(changes.shieldEvents),
    ]);
    return r.rows[0]!.r;
  }

  async pull(userId: string, cursor: number, limit: number) {
    const r = await this.db.query<{ r: Pulled }>('select zenith_sync_pull($1, $2, $3) as r', [userId, cursor, limit]);
    return r.rows[0]!.r;
  }
}
