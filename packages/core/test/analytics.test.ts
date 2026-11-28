import { describe, expect, it } from 'vitest';
import { completionSeries, habitStats, insights, periodSummary } from '../src/analytics';
import { dayRange, weekdayIndex } from '../src/dates';
import { buildHistory } from '../src/streaks';
import { EVERY_DAY, entryId, type Entry, type Habit } from '../src/types';

const TODAY = '2026-11-21';
const base: Habit = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Read',
  category: 'mind',
  kind: 'check',
  target: 1,
  unit: null,
  increment: null,
  scheduleDays: EVERY_DAY,
  timeOfDay: 'anytime',
  reminderTime: null,
  sortOrder: 0,
  createdDay: '2026-09-01',
  archivedDay: null,
  updatedAt: 0,
  deletedAt: null,
};
const mk = (h: Habit, day: string): Entry => ({ id: entryId(h.id, day), habitId: h.id, day, value: h.target, source: 'manual', updatedAt: 0, deletedAt: null });

describe('periodSummary', () => {
  it('computes rate and delta vs the previous period, ignoring pending today', () => {
    const h = { ...base, createdDay: '2026-11-01' };
    // previous week (Nov 8–14): 7/7; this week (Nov 15–21): 3 of 6 past days
    const entries = [...dayRange('2026-11-08', '2026-11-14'), '2026-11-15', '2026-11-16', '2026-11-17'].map((d) => mk(h, d));
    const input = { habits: [h], entries, shieldEvents: [], today: TODAY };
    const s = periodSummary(buildHistory(input), TODAY, 'week');
    expect(s.rate).toBeCloseTo(0.5);
    expect(s.previousRate).toBe(1);
    expect(s.delta).toBe(-50);
    expect(s.completeDays).toBe(3);
  });

  it('returns null rates when nothing was scheduled', () => {
    const s = periodSummary([], TODAY, 'month');
    expect(s).toEqual({ rate: null, previousRate: null, delta: null, completeDays: 0 });
  });
});

describe('completionSeries', () => {
  it('has one point per day with null for days before any habit', () => {
    const h = { ...base, createdDay: '2026-11-20' };
    const input = { habits: [h], entries: [mk(h, '2026-11-20')], shieldEvents: [], today: TODAY };
    const s = completionSeries(buildHistory(input), TODAY, 3);
    expect(s).toEqual([
      { day: '2026-11-19', rate: null },
      { day: '2026-11-20', rate: 1 },
      { day: '2026-11-21', rate: 0 },
    ]);
  });
});

describe('habitStats', () => {
  it('rates each habit over the window', () => {
    const h = { ...base, createdDay: '2026-11-12' };
    const entries = dayRange('2026-11-12', '2026-11-16').map((d) => mk(h, d));
    const input = { habits: [h], entries, shieldEvents: [], today: TODAY };
    const [stat] = habitStats(input, buildHistory(input), 30);
    // Nov 12–20 scheduled (9 days; today pending not counted), 5 met
    expect(stat).toMatchObject({ met: 5, scheduled: 9, streak: 0 });
  });
});

describe('insights', () => {
  it('finds a weak weekday, a locked-in habit and a slipping habit', () => {
    const strong = { ...base };
    const weak = { ...base, id: '00000000-0000-4000-8000-000000000002', name: 'Stretch', kind: 'duration' as const, target: 15 };
    const days = dayRange('2026-09-01', '2026-11-20');
    const entries = [
      // strong: every day except Sundays
      ...days.filter((d) => weekdayIndex(d) !== 6).map((d) => mk(strong, d)),
      // weak: only Mondays
      ...days.filter((d) => weekdayIndex(d) === 0).map((d) => mk(weak, d)),
    ];
    const input = { habits: [strong, weak], entries, shieldEvents: [], today: TODAY };
    const ids = insights(input, buildHistory(input)).map((i) => i.id);
    expect(ids).toEqual(['weekday', 'consistent', 'at-risk']);
  });
});
