import type { Entry, Habit, ShieldEvent } from '@zenith/core';
import { getDb } from '../db/database';
import { emitDbChange } from '../db/events';
import { getMeta, setMeta } from '../db/repo';
import { request } from '../lib/api';
import { useSession } from '../lib/session';

const BATCH = 500;

interface SyncResponse {
  cursor: number;
  hasMore: boolean;
  changes: { habits: Habit[]; entries: Entry[]; shieldEvents: ShieldEvent[] };
  rejected: { table: string; id: string }[];
}

type Dirty<T> = T & { dirty: number };
const clean = <T extends object>(rows: Dirty<T>[]): T[] =>
  rows.map(({ dirty: _d, ...r }) => r as unknown as T);

const HABIT_COLS = ['id', 'name', 'category', 'kind', 'target', 'unit', 'increment', 'scheduleDays', 'timeOfDay', 'reminderTime', 'sortOrder', 'createdDay', 'archivedDay', 'updatedAt', 'deletedAt'] as const;
const ENTRY_COLS = ['id', 'habitId', 'day', 'value', 'source', 'updatedAt', 'deletedAt'] as const;
const SHIELD_COLS = ['id', 'day', 'createdAt', 'updatedAt', 'deletedAt'] as const;

/** Apply a remote row only if it is newer than the local one (last write wins). */
async function applyRemote(table: string, cols: readonly string[], rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const db = getDb();
  const sql = `INSERT INTO ${table} (${cols.join(', ')}, dirty) VALUES (${cols.map(() => '?').join(', ')}, 0)
    ON CONFLICT(id) DO UPDATE SET ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}, dirty = 0
    WHERE excluded.updatedAt > ${table}.updatedAt`;
  const stmt = await db.prepareAsync(sql);
  try {
    for (const r of rows) await stmt.executeAsync(...cols.map((c) => (r[c] ?? null) as string | number | null));
  } finally {
    await stmt.finalizeAsync();
  }
}

/** Clear `dirty` only on rows not edited again while the request was in flight. */
async function markClean(table: string, rows: { id: string; updatedAt: number }[]) {
  const db = getDb();
  for (const r of rows) await db.runAsync(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updatedAt = ?`, r.id, r.updatedAt);
}

let running: Promise<void> | null = null;
let again = false;

async function runOnce() {
  const db = getDb();
  let cursor = Number((await getMeta('syncCursor')) ?? 0);
  let changedAnything = false;

  for (let round = 0; round < 50; round++) {
    const habits = await db.getAllAsync<Dirty<Habit>>('SELECT * FROM habits WHERE dirty = 1 LIMIT ?', BATCH);
    // Entries go only after their habit has been pushed.
    const entries = habits.length
      ? []
      : await db.getAllAsync<Dirty<Entry>>('SELECT * FROM entries WHERE dirty = 1 LIMIT ?', BATCH);
    const shieldEvents = await db.getAllAsync<Dirty<ShieldEvent>>('SELECT * FROM shield_events WHERE dirty = 1 LIMIT ?', BATCH);

    const res = await request<SyncResponse>('POST', '/sync', {
      cursor,
      changes: { habits: clean(habits), entries: clean(entries), shieldEvents: clean(shieldEvents) },
    });

    await db.withTransactionAsync(async () => {
      await markClean('habits', habits);
      await markClean('entries', entries);
      await markClean('shield_events', shieldEvents);
      await applyRemote('habits', HABIT_COLS, res.changes.habits as unknown as Record<string, unknown>[]);
      await applyRemote('entries', ENTRY_COLS, res.changes.entries as unknown as Record<string, unknown>[]);
      await applyRemote('shield_events', SHIELD_COLS, res.changes.shieldEvents as unknown as Record<string, unknown>[]);
    });
    cursor = res.cursor;
    await setMeta('syncCursor', String(cursor));
    if (res.changes.habits.length || res.changes.entries.length || res.changes.shieldEvents.length) changedAnything = true;

    const pushedAll = habits.length < BATCH && entries.length < BATCH && shieldEvents.length < BATCH;
    const moreDirty = await db.getFirstAsync<{ n: number }>(
      'SELECT (SELECT COUNT(*) FROM habits WHERE dirty = 1) + (SELECT COUNT(*) FROM entries WHERE dirty = 1) + (SELECT COUNT(*) FROM shield_events WHERE dirty = 1) AS n',
    );
    if (!res.hasMore && pushedAll && !moreDirty?.n) break;
  }
  await setMeta('lastSyncedAt', String(Date.now()));
  if (changedAnything) emitDbChange();
}

/** Run a sync now. Concurrent calls coalesce into one follow-up run. */
export async function syncNow(): Promise<void> {
  if (useSession.getState().status !== 'signedIn') return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } catch {
      // Offline or server error: dirty rows stay dirty and are retried later.
    } finally {
      running = null;
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Debounced sync after local writes. */
export function scheduleSync(delayMs = 2000) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delayMs);
}
