import { addDays, dayRange, weekdayIndex } from './dates';
import type { Day, DayRecord, Entry, Habit, ShieldEvent } from './types';

export const SHIELD_START = 1;
export const SHIELD_MAX = 3;
export const SHIELD_EARN_EVERY = 10;
export const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365] as const;

export interface StreakInput {
  habits: Habit[];
  entries: Entry[];
  shieldEvents: ShieldEvent[];
  today: Day;
}

export function isScheduled(h: Habit, day: Day): boolean {
  if (h.deletedAt != null) return false;
  if (day < h.createdDay) return false;
  if (h.archivedDay && day >= h.archivedDay) return false;
  return (h.scheduleDays & (1 << weekdayIndex(day))) !== 0;
}

export function goalOf(h: Habit): number {
  return h.kind === 'check' ? 1 : h.target;
}

export function isMet(h: Habit, value: number | undefined): boolean {
  return (value ?? 0) >= goalOf(h);
}

/** Map of `habitId:day` → value, ignoring deleted entries. */
export function indexEntries(entries: Entry[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of entries) if (e.deletedAt == null) m.set(`${e.habitId}:${e.day}`, e.value);
  return m;
}

interface Replay {
  records: DayRecord[];
  balance: number;
  earned: number;
  used: Day[];
  run: number;
}

/**
 * Walk every day from the first habit's start to today, deriving each day's
 * status and the shield ledger in one chronological pass. Deterministic, so
 * every device and the server agree.
 */
function replay({ habits, entries, shieldEvents, today }: StreakInput): Replay {
  const live = habits.filter((h) => h.deletedAt == null);
  const out: Replay = { records: [], balance: SHIELD_START, earned: 0, used: [], run: 0 };
  if (live.length === 0) return out;

  const values = indexEntries(entries);
  const shieldDays = new Set(shieldEvents.filter((s) => s.deletedAt == null && s.day < today).map((s) => s.day));
  const start = live.reduce((min, h) => (h.createdDay < min ? h.createdDay : min), live[0]!.createdDay);

  for (const day of dayRange(start, today)) {
    const scheduled = live.filter((h) => isScheduled(h, day));
    const done = scheduled.filter((h) => isMet(h, values.get(`${h.id}:${day}`))).length;

    let status: DayRecord['status'];
    if (scheduled.length === 0) status = 'rest';
    else if (done === scheduled.length) status = 'complete';
    else if (day === today) status = 'pending';
    else if (shieldDays.has(day) && out.balance > 0) {
      status = 'frozen';
      out.balance -= 1;
      out.used.push(day);
    } else status = 'missed';

    if (status === 'complete') {
      out.run += 1;
      if (out.run % SHIELD_EARN_EVERY === 0) {
        out.earned += 1;
        out.balance = Math.min(SHIELD_MAX, out.balance + 1);
      }
    } else if (status === 'missed') {
      out.run = 0;
    }
    out.records.push({ day, status, scheduled: scheduled.length, done });
  }
  return out;
}

export function buildHistory(input: StreakInput): DayRecord[] {
  return replay(input).records;
}

export interface ShieldLedger {
  balance: number;
  earned: number;
  /** Days actually frozen (valid shield uses). */
  used: Day[];
  /** Complete days still needed for the next shield. */
  nextShieldIn: number;
  max: number;
}

export function shieldLedger(input: StreakInput): ShieldLedger {
  const r = replay(input);
  return {
    balance: r.balance,
    earned: r.earned,
    used: r.used,
    nextShieldIn: SHIELD_EARN_EVERY - (r.run % SHIELD_EARN_EVERY),
    max: SHIELD_MAX,
  };
}

/** Count complete days walking back from `fromIndex`; rest/frozen/pending skip, missed stops. */
function countBack(records: DayRecord[], fromIndex: number): number {
  let n = 0;
  for (let i = fromIndex; i >= 0; i--) {
    const s = records[i]!.status;
    if (s === 'complete') n++;
    else if (s === 'missed') break;
  }
  return n;
}

export interface StreakResult {
  current: number;
  best: number;
  todayComplete: boolean;
  /** Yesterday was missed but can still be saved today. */
  atRisk: boolean;
  /** Streak kept if yesterday is recovered (late log or shield). */
  streakIfRecovered: number;
  missedDay: Day | null;
  records: DayRecord[];
}

export function computeStreak(input: StreakInput): StreakResult {
  const records = buildHistory(input);
  const last = records.length - 1;
  const todayRec = records[last];
  const todayComplete = todayRec?.day === input.today && todayRec.status === 'complete';

  const current = countBack(records, last);

  let best = 0;
  let run = 0;
  for (const r of records) {
    if (r.status === 'complete') best = Math.max(best, ++run);
    else if (r.status === 'missed') run = 0;
  }

  const yesterday = addDays(input.today, -1);
  const yIndex = records.findIndex((r) => r.day === yesterday);
  const yMissed = yIndex >= 0 && records[yIndex]!.status === 'missed';
  const prior = yMissed ? countBack(records, yIndex - 1) : 0;
  const atRisk = yMissed && prior > 0;

  return {
    current,
    best,
    todayComplete,
    atRisk,
    streakIfRecovered: atRisk ? prior + (todayComplete ? 1 : 0) : current,
    missedDay: yMissed ? yesterday : null,
    records,
  };
}

/** Consecutive scheduled days this habit was met. Frozen days and a not-yet-done today are skipped. */
export function habitStreak(h: Habit, input: StreakInput, records = buildHistory(input)): number {
  const values = indexEntries(input.entries);
  const frozen = new Set(records.filter((r) => r.status === 'frozen').map((r) => r.day));
  let n = 0;
  for (let day = input.today; day >= h.createdDay; day = addDays(day, -1)) {
    if (!isScheduled(h, day)) continue;
    if (isMet(h, values.get(`${h.id}:${day}`))) n++;
    else if (frozen.has(day) || day === input.today) continue;
    else break;
  }
  return n;
}

export interface RecoveryState {
  active: boolean;
  day: Day;
  missing: { habitId: string; value: number; target: number }[];
  shieldsAvailable: number;
  streakIfRecovered: number;
}

/** What it takes to save yesterday, if it was missed. */
export function recoveryState(input: StreakInput): RecoveryState {
  const day = addDays(input.today, -1);
  const streak = computeStreak(input);
  const ledger = shieldLedger(input);
  const values = indexEntries(input.entries);
  const active = streak.missedDay === day;
  const missing = active
    ? input.habits
        .filter((h) => isScheduled(h, day) && !isMet(h, values.get(`${h.id}:${day}`)))
        .map((h) => ({ habitId: h.id, value: values.get(`${h.id}:${day}`) ?? 0, target: goalOf(h) }))
    : [];
  return { active, day, missing, shieldsAvailable: ledger.balance, streakIfRecovered: streak.streakIfRecovered };
}

/** The milestone just reached by `streak`, if any. */
export function milestoneFor(streak: number): number | null {
  return (MILESTONES as readonly number[]).includes(streak) ? streak : null;
}
