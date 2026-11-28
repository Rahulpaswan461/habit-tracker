import { addDays, WEEKDAY_NAMES, weekdayIndex } from './dates';
import { computeStreak, habitStreak, indexEntries, isMet, isScheduled, type StreakInput } from './streaks';
import type { Day, DayRecord, Habit } from './types';

export const RANGES = { week: 7, month: 30, quarter: 90, year: 365 } as const;
export type RangeKey = keyof typeof RANGES;

export interface DayRate {
  day: Day;
  /** done / scheduled, or null on rest and frozen days. */
  rate: number | null;
}

/** Daily completion rate for the last `days` days ending today. */
export function completionSeries(records: DayRecord[], today: Day, days: number): DayRate[] {
  const byDay = new Map(records.map((r) => [r.day, r]));
  const out: DayRate[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const r = byDay.get(day);
    out.push({ day, rate: r && r.scheduled > 0 && r.status !== 'frozen' ? r.done / r.scheduled : null });
  }
  return out;
}

function windowRate(records: DayRecord[], from: Day, to: Day): number | null {
  let done = 0;
  let scheduled = 0;
  for (const r of records) {
    if (r.day < from || r.day > to || r.status === 'frozen' || r.status === 'pending') continue;
    done += r.done;
    scheduled += r.scheduled;
  }
  return scheduled === 0 ? null : done / scheduled;
}

export interface PeriodSummary {
  /** 0–1, or null when nothing was scheduled. Today is excluded until it is complete. */
  rate: number | null;
  previousRate: number | null;
  /** Change in percentage points vs the previous period. */
  delta: number | null;
  completeDays: number;
}

export function periodSummary(records: DayRecord[], today: Day, range: RangeKey): PeriodSummary {
  const n = RANGES[range];
  const from = addDays(today, -(n - 1));
  const prevFrom = addDays(from, -n);
  const prevTo = addDays(from, -1);
  const rate = windowRate(records, from, today);
  const previousRate = windowRate(records, prevFrom, prevTo);
  const completeDays = records.filter((r) => r.day >= from && r.status === 'complete').length;
  return {
    rate,
    previousRate,
    delta: rate != null && previousRate != null ? Math.round((rate - previousRate) * 1000) / 10 : null,
    completeDays,
  };
}

export interface HabitStat {
  habitId: string;
  met: number;
  scheduled: number;
  rate: number | null;
  streak: number;
}

/** Per-habit consistency over the last `days` days (today counts only if met). */
export function habitStats(input: StreakInput, records: DayRecord[], days = 30): HabitStat[] {
  const values = indexEntries(input.entries);
  const from = addDays(input.today, -(days - 1));
  return input.habits
    .filter((h) => h.deletedAt == null && h.archivedDay == null)
    .map((h) => {
      let met = 0;
      let scheduled = 0;
      for (let d = from; d <= input.today; d = addDays(d, 1)) {
        if (!isScheduled(h, d)) continue;
        const ok = isMet(h, values.get(`${h.id}:${d}`));
        if (d === input.today && !ok) continue;
        scheduled++;
        if (ok) met++;
      }
      return { habitId: h.id, met, scheduled, rate: scheduled ? met / scheduled : null, streak: habitStreak(h, input, records) };
    });
}

export interface Insight {
  id: string;
  tone: 'positive' | 'warning' | 'info';
  title: string;
  body: string;
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Plain-language observations from the user's own history. */
export function insights(input: StreakInput, records: DayRecord[]): Insight[] {
  const out: Insight[] = [];
  const recent = records.filter((r) => r.day >= addDays(input.today, -55) && r.day < input.today && r.scheduled > 0 && r.status !== 'frozen');

  // Best and weakest weekday (needs about 3 weeks of data).
  if (recent.length >= 21) {
    const sums = Array.from({ length: 7 }, () => ({ done: 0, scheduled: 0 }));
    for (const r of recent) {
      const s = sums[weekdayIndex(r.day)]!;
      s.done += r.done;
      s.scheduled += r.scheduled;
    }
    const rates = sums.map((s, i) => ({ i, rate: s.scheduled ? s.done / s.scheduled : null })).filter((x) => x.rate != null) as { i: number; rate: number }[];
    rates.sort((a, b) => b.rate - a.rate);
    const best = rates[0];
    const worst = rates[rates.length - 1];
    if (best && worst && best.rate - worst.rate >= 0.15) {
      out.push({
        id: 'weekday',
        tone: 'info',
        title: `${WEEKDAY_NAMES[worst.i]}s are hardest`,
        body: `${pct(worst.rate)} done, against ${pct(best.rate)} on ${WEEKDAY_NAMES[best.i]}s.`,
      });
    }
  }

  const stats = habitStats(input, records, 30).filter((s) => s.scheduled >= 7 && s.rate != null);
  const name = (id: string) => input.habits.find((h) => h.id === id)?.name ?? 'This habit';
  if (stats.length > 0) {
    const top = [...stats].sort((a, b) => b.rate! - a.rate! || b.streak - a.streak)[0]!;
    if (top.rate! >= 0.8) {
      out.push({ id: 'consistent', tone: 'positive', title: `${name(top.habitId)} is on track`, body: `${pct(top.rate!)} in the last 30 days.` });
    }
  }

  const twoWeeks = habitStats(input, records, 14).filter((s) => s.scheduled >= 5 && s.rate != null);
  const weak = [...twoWeeks].sort((a, b) => a.rate! - b.rate!)[0];
  if (weak && weak.rate! < 0.6) {
    const h = input.habits.find((x) => x.id === weak.habitId);
    const tip = h && h.kind !== 'check' ? 'Try a lower target.' : 'Try another time of day.';
    out.push({ id: 'at-risk', tone: 'warning', title: `${name(weak.habitId)} is slipping`, body: `${weak.met} of ${weak.scheduled} in two weeks. ${tip}` });
  }

  return out;
}

/** Sum of a habit's values per day (e.g. steps) for the last `days` days. */
export function valueSeries(habit: Habit, input: StreakInput, days: number): { day: Day; value: number }[] {
  const values = indexEntries(input.entries);
  const out: { day: Day; value: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(input.today, -i);
    out.push({ day, value: values.get(`${habit.id}:${day}`) ?? 0 });
  }
  return out;
}

export interface HabitDay {
  day: Day;
  scheduled: boolean;
  value: number;
  met: boolean;
}

/** Day-by-day history of one habit for the last `days` days (oldest first). */
export function habitHistory(habit: Habit, input: StreakInput, days: number): HabitDay[] {
  const values = indexEntries(input.entries);
  const out: HabitDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(input.today, -i);
    const value = values.get(`${habit.id}:${day}`) ?? 0;
    out.push({ day, scheduled: isScheduled(habit, day), value, met: isMet(habit, value) });
  }
  return out;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  /** 0–1 progress toward earning it. */
  progress: number;
  progressLabel: string;
}

/** Milestones people can earn. Derived from history, so every device agrees. */
export function achievements(input: StreakInput, records: DayRecord[], bestStreak: number, shieldsEarned: number): Achievement[] {
  const values = indexEntries(input.entries);
  const habitsById = new Map(input.habits.map((h) => [h.id, h]));
  let checkIns = 0;
  for (const e of input.entries) {
    const h = habitsById.get(e.habitId);
    if (e.deletedAt == null && h && isMet(h, values.get(`${e.habitId}:${e.day}`))) checkIns++;
  }
  const perfectDays = records.filter((r) => r.status === 'complete').length;
  const recovered = input.entries.some((e) => e.source === 'recovery' && e.deletedAt == null) || records.some((r) => r.status === 'frozen');
  const habitCount = input.habits.filter((h) => h.deletedAt == null).length;

  const count = (id: string, title: string, description: string, have: number, need: number, unit: string): Achievement => ({
    id,
    title,
    description,
    earned: have >= need,
    progress: Math.min(1, have / need),
    progressLabel: `${Math.min(have, need)} of ${need} ${unit}`,
  });

  return [
    count('first-check', 'First step', 'Complete a habit for the first time.', checkIns, 1, 'check-in'),
    count('first-perfect', 'Perfect day', 'Finish every habit scheduled for a day.', perfectDays, 1, 'day'),
    count('streak-3', 'Warming up', 'Reach a 3-day streak.', bestStreak, 3, 'days'),
    count('streak-7', 'One full week', 'Reach a 7-day streak.', bestStreak, 7, 'days'),
    count('streak-30', 'Habit formed', 'Reach a 30-day streak.', bestStreak, 30, 'days'),
    count('streak-100', 'Unstoppable', 'Reach a 100-day streak.', bestStreak, 100, 'days'),
    count('shield-1', 'Safety net', 'Earn your first streak shield.', shieldsEarned, 1, 'shield'),
    {
      id: 'comeback',
      title: 'Comeback',
      description: 'Save a missed day with a late log or a shield.',
      earned: recovered,
      progress: recovered ? 1 : 0,
      progressLabel: recovered ? 'Done' : 'Not yet',
    },
    count('perfect-50', 'Fifty perfect days', 'Complete 50 days in total.', perfectDays, 50, 'days'),
    count('checkins-100', 'Century', 'Log 100 completed habits.', checkIns, 100, 'check-ins'),
    count('habits-5', 'Full routine', 'Track 5 habits.', habitCount, 5, 'habits'),
  ];
}

export interface StreakComparison {
  days: number;
  missDays: number[];
  /** Streak each day in a typical app: one miss resets it to zero. */
  typical: number[];
  /** Streak each day with Zenith's rules (misses covered by shields). */
  zenith: number[];
}

/**
 * Illustration for new users: the same month with a few off days, counted the
 * usual way versus with Zenith's real streak and shield rules.
 */
export function compareStreaks(days = 30, missDays = [8, 16, 25]): StreakComparison {
  const start = '2026-01-01';
  const habit: Habit = {
    id: '00000000-0000-4000-8000-00000000c0de', name: 'Demo', category: 'custom', kind: 'check', target: 1, unit: null, increment: null,
    scheduleDays: 127, timeOfDay: 'anytime', reminderTime: null, sortOrder: 0, createdDay: start, archivedDay: null, updatedAt: 0, deletedAt: null,
  };
  const dayOf = (n: number) => addDays(start, n - 1);
  const entries = [];
  const shieldEvents = [];
  for (let n = 1; n <= days; n++) {
    if (missDays.includes(n)) {
      shieldEvents.push({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, day: dayOf(n), createdAt: 0, updatedAt: 0, deletedAt: null });
    } else {
      entries.push({ id: `${habit.id}:${dayOf(n)}`, habitId: habit.id, day: dayOf(n), value: 1, source: 'manual' as const, updatedAt: 0, deletedAt: null });
    }
  }
  const typical: number[] = [];
  const zenith: number[] = [];
  let run = 0;
  for (let n = 1; n <= days; n++) {
    run = missDays.includes(n) ? 0 : run + 1;
    typical.push(run);
    // Evaluate on the following morning, so a missed day has been covered by its shield.
    const input = { habits: [habit], entries: entries.filter((e) => e.day <= dayOf(n)), shieldEvents, today: dayOf(n + 1) };
    zenith.push(computeStreak(input).current);
  }
  return { days, missDays, typical, zenith };
}
