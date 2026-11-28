import {
  entryId,
  toDay,
  type Day,
  type Entry,
  type EntrySource,
  type Habit,
  type ShieldEvent,
} from '@zenith/core';
import { randomUUID } from 'expo-crypto';
import { getDb } from './database';
import { emitDbChange } from './events';

type Row<T> = T & { dirty?: number };
const strip = <T extends object>(r: Row<T>): T => {
  const { dirty: _d, ...rest } = r as Row<T> & { dirty?: number };
  return rest as T;
};

let afterWrite: () => void = () => {};
/** Called after every local write (the sync engine hooks in here). */
export function setAfterWrite(fn: () => void) {
  afterWrite = fn;
}
function changed() {
  emitDbChange();
  afterWrite();
}

// ---------- reads ----------

export async function listHabits(): Promise<Habit[]> {
  const rows = await getDb().getAllAsync<Row<Habit>>('SELECT * FROM habits WHERE deletedAt IS NULL ORDER BY sortOrder, name');
  return rows.map(strip);
}

export async function getHabit(id: string): Promise<Habit | null> {
  const row = await getDb().getFirstAsync<Row<Habit>>('SELECT * FROM habits WHERE id = ?', id);
  return row ? strip(row) : null;
}

export async function listEntries(): Promise<Entry[]> {
  const rows = await getDb().getAllAsync<Row<Entry>>('SELECT * FROM entries WHERE deletedAt IS NULL');
  return rows.map(strip);
}

export async function listShieldEvents(): Promise<ShieldEvent[]> {
  const rows = await getDb().getAllAsync<Row<ShieldEvent>>('SELECT * FROM shield_events WHERE deletedAt IS NULL');
  return rows.map(strip);
}

export interface HealthDay {
  day: Day;
  steps: number;
  activeKcal: number;
  activeMinutes: number;
}

export async function listHealth(): Promise<HealthDay[]> {
  return getDb().getAllAsync<HealthDay>('SELECT day, steps, activeKcal, activeMinutes FROM health_daily ORDER BY day');
}

// ---------- meta (small key/value settings) ----------

export async function getMeta(key: string): Promise<string | null> {
  const row = await getDb().getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string | null) {
  if (value == null) await getDb().runAsync('DELETE FROM meta WHERE key = ?', key);
  else await getDb().runAsync('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
  emitDbChange();
}

// ---------- habit writes ----------

const HABIT_COLS = [
  'id', 'name', 'category', 'kind', 'target', 'unit', 'increment', 'scheduleDays', 'timeOfDay',
  'reminderTime', 'sortOrder', 'createdDay', 'archivedDay', 'updatedAt', 'deletedAt',
] as const;

async function writeHabit(h: Habit) {
  const placeholders = HABIT_COLS.map(() => '?').join(', ');
  const updates = HABIT_COLS.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
  await getDb().runAsync(
    `INSERT INTO habits (${HABIT_COLS.join(', ')}, dirty) VALUES (${placeholders}, 1)
     ON CONFLICT(id) DO UPDATE SET ${updates}, dirty = 1`,
    ...HABIT_COLS.map((c) => h[c]),
  );
}

export type HabitDraft = Omit<Habit, 'id' | 'createdDay' | 'archivedDay' | 'updatedAt' | 'deletedAt' | 'sortOrder'> &
  Partial<Pick<Habit, 'id' | 'sortOrder'>>;

export async function saveHabit(draft: HabitDraft): Promise<Habit> {
  const existing = draft.id ? await getHabit(draft.id) : null;
  const maxOrder = await getDb().getFirstAsync<{ m: number | null }>('SELECT MAX(sortOrder) AS m FROM habits');
  const habit: Habit = {
    ...draft,
    id: existing?.id ?? randomUUID(),
    sortOrder: draft.sortOrder ?? existing?.sortOrder ?? (maxOrder?.m ?? -1) + 1,
    createdDay: existing?.createdDay ?? toDay(),
    archivedDay: existing?.archivedDay ?? null,
    updatedAt: Date.now(),
    deletedAt: null,
  };
  await writeHabit(habit);
  changed();
  return habit;
}

export async function archiveHabit(id: string, archived: boolean) {
  const h = await getHabit(id);
  if (!h) return;
  await writeHabit({ ...h, archivedDay: archived ? toDay() : null, updatedAt: Date.now() });
  changed();
}

export async function deleteHabit(id: string) {
  const h = await getHabit(id);
  if (!h) return;
  await writeHabit({ ...h, deletedAt: Date.now(), updatedAt: Date.now() });
  changed();
}

// ---------- entry writes ----------

export async function getEntryValue(habitId: string, day: Day): Promise<number> {
  const row = await getDb().getFirstAsync<{ value: number }>('SELECT value FROM entries WHERE id = ? AND deletedAt IS NULL', entryId(habitId, day));
  return row?.value ?? 0;
}

export async function setEntry(habitId: string, day: Day, value: number, source: EntrySource = 'manual', notify = true) {
  const now = Date.now();
  await getDb().runAsync(
    `INSERT INTO entries (id, habitId, day, value, source, updatedAt, deletedAt, dirty) VALUES (?, ?, ?, ?, ?, ?, NULL, 1)
     ON CONFLICT(id) DO UPDATE SET value = excluded.value, source = excluded.source, updatedAt = excluded.updatedAt, deletedAt = NULL, dirty = 1`,
    entryId(habitId, day), habitId, day, Math.max(0, value), source, now,
  );
  if (notify) changed();
}

/**
 * Add to today's value in one SQL statement, so rapid taps never overwrite
 * each other. Returns the new total.
 */
export async function addToEntry(habitId: string, day: Day, delta: number, source: EntrySource = 'manual'): Promise<number> {
  const now = Date.now();
  await getDb().runAsync(
    `INSERT INTO entries (id, habitId, day, value, source, updatedAt, deletedAt, dirty) VALUES (?, ?, ?, MAX(0, ?), ?, ?, NULL, 1)
     ON CONFLICT(id) DO UPDATE SET
       value = MAX(0, CASE WHEN entries.deletedAt IS NULL THEN entries.value ELSE 0 END + excluded.value),
       source = excluded.source, updatedAt = excluded.updatedAt, deletedAt = NULL, dirty = 1`,
    entryId(habitId, day), habitId, day, delta, source, now,
  );
  changed();
  return getEntryValue(habitId, day);
}

// ---------- shields ----------

export async function spendShield(day: Day) {
  const now = Date.now();
  await getDb().runAsync(
    'INSERT INTO shield_events (id, day, createdAt, updatedAt, deletedAt, dirty) VALUES (?, ?, ?, ?, NULL, 1)',
    randomUUID(), day, now, now,
  );
  changed();
}

// ---------- health ----------

export async function saveHealthDay(h: HealthDay) {
  await getDb().runAsync(
    `INSERT INTO health_daily (day, steps, activeKcal, activeMinutes, updatedAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET steps = excluded.steps, activeKcal = excluded.activeKcal, activeMinutes = excluded.activeMinutes, updatedAt = excluded.updatedAt`,
    h.day, h.steps, h.activeKcal, h.activeMinutes, Date.now(),
  );
}

export { changed as notifyChanged };
