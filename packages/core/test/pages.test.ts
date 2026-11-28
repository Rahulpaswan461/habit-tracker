import { describe, expect, it } from 'vitest';
import { achievements, habitHistory } from '../src/analytics';
import { addMonths, dayRange, monthGrid } from '../src/dates';
import { buildHistory, computeStreak, shieldLedger } from '../src/streaks';
import { EVERY_DAY, entryId, type Entry, type Habit } from '../src/types';

const TODAY = '2026-11-21';
const h: Habit = {
  id: '00000000-0000-4000-8000-000000000001', name: 'Read', category: 'mind', kind: 'check', target: 1, unit: null, increment: null,
  scheduleDays: EVERY_DAY, timeOfDay: 'anytime', reminderTime: null, sortOrder: 0, createdDay: '2026-11-01', archivedDay: null, updatedAt: 0, deletedAt: null,
};
const mk = (day: string, source: Entry['source'] = 'manual'): Entry => ({ id: entryId(h.id, day), habitId: h.id, day, value: 1, source, updatedAt: 0, deletedAt: null });

describe('monthGrid', () => {
  it('lays a month out in Monday-first weeks', () => {
    const g = monthGrid('2026-11'); // 1 Nov 2026 is a Sunday
    expect(g[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(g[g.length - 1]![0]).toBe('2026-11-30');
    expect(g.flat().filter(Boolean)).toHaveLength(30);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
  it('moves between months and years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('habitHistory', () => {
  it('returns one row per day, oldest first', () => {
    const input = { habits: [h], entries: [mk('2026-11-20')], shieldEvents: [], today: TODAY };
    const rows = habitHistory(h, input, 3);
    expect(rows.map((r) => [r.day, r.met])).toEqual([
      ['2026-11-19', false],
      ['2026-11-20', true],
      ['2026-11-21', false],
    ]);
  });
});

describe('achievements', () => {
  it('tracks earned milestones and progress', () => {
    const entries = [...dayRange('2026-11-01', '2026-11-07').map((d) => mk(d)), mk('2026-11-09', 'recovery')];
    const input = { habits: [h], entries, shieldEvents: [], today: TODAY };
    const records = buildHistory(input);
    const list = achievements(input, records, computeStreak(input).best, shieldLedger(input).earned);
    const byId = Object.fromEntries(list.map((a) => [a.id, a]));
    expect(byId['first-check']!.earned).toBe(true);
    expect(byId['streak-7']!.earned).toBe(true);
    expect(byId['streak-30']).toMatchObject({ earned: false, progressLabel: '7 of 30 days' });
    expect(byId.comeback!.earned).toBe(true);
    expect(byId['shield-1']!.earned).toBe(false);
  });
});

import { compareStreaks } from '../src/analytics';

describe('compareStreaks', () => {
  it('shows the same month two ways: reset on a miss vs kept by shields', () => {
    const c = compareStreaks(30, [8, 16, 25]);
    expect(c.typical[6]).toBe(7);
    expect(c.typical[7]).toBe(0); // day 8 missed: typical app resets
    expect(c.typical[29]).toBe(5);
    expect(c.zenith[7]).toBe(7); // day 8 covered by the starting shield: streak held
    expect(c.zenith[29]).toBe(27); // every off day covered: 30 days minus 3 off days
    expect(Math.max(...c.typical)).toBeLessThan(c.zenith[29]!);
  });
});
