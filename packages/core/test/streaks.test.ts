import { describe, expect, it } from 'vitest';
import { addDays, dayRange } from '../src/dates';
import {
  buildHistory,
  computeStreak,
  habitStreak,
  isScheduled,
  recoveryState,
  shieldLedger,
} from '../src/streaks';
import { EVERY_DAY, entryId, type Entry, type Habit, type ShieldEvent } from '../src/types';

const TODAY = '2026-11-21'; // Saturday

function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: over.id ?? '00000000-0000-4000-8000-000000000001',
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
    createdDay: '2026-10-01',
    archivedDay: null,
    updatedAt: 0,
    deletedAt: null,
    ...over,
  };
}

function entry(h: Habit, day: string, value = h.target, over: Partial<Entry> = {}): Entry {
  return { id: entryId(h.id, day), habitId: h.id, day, value, source: 'manual', updatedAt: 0, deletedAt: null, ...over };
}

function shield(day: string): ShieldEvent {
  return { id: `00000000-0000-4000-8000-${day.replace(/-/g, '').padStart(12, '0')}`, day, createdAt: 0, updatedAt: 0, deletedAt: null };
}

/** Entries for `h` on every day from start to end. */
function doneRange(h: Habit, start: string, end: string, value = h.target) {
  return dayRange(start, end).map((d) => entry(h, d, value));
}

describe('isScheduled', () => {
  it('respects created day, archive day, weekday mask and deletion', () => {
    const weekdaysOnly = habit({ scheduleDays: 0b0011111, createdDay: '2026-11-01' });
    expect(isScheduled(weekdaysOnly, '2026-11-20')).toBe(true); // Friday
    expect(isScheduled(weekdaysOnly, '2026-11-21')).toBe(false); // Saturday
    expect(isScheduled(weekdaysOnly, '2026-10-30')).toBe(false); // before created
    expect(isScheduled(habit({ archivedDay: '2026-11-10' }), '2026-11-10')).toBe(false);
    expect(isScheduled(habit({ archivedDay: '2026-11-10' }), '2026-11-09')).toBe(true);
    expect(isScheduled(habit({ deletedAt: 1 }), '2026-11-09')).toBe(false);
  });
});

describe('buildHistory', () => {
  it('marks complete, missed, rest and pending days', () => {
    const h = habit({ createdDay: '2026-11-17', scheduleDays: 0b1011111 }); // not Saturday
    const history = buildHistory({
      habits: [h],
      entries: [entry(h, '2026-11-17'), entry(h, '2026-11-19')],
      shieldEvents: [],
      today: TODAY,
    });
    const byDay = Object.fromEntries(history.map((r) => [r.day, r.status]));
    expect(byDay).toEqual({
      '2026-11-17': 'complete',
      '2026-11-18': 'missed',
      '2026-11-19': 'complete',
      '2026-11-20': 'missed',
      '2026-11-21': 'rest',
    });
  });

  it('counts a count habit only when value reaches target', () => {
    const water = habit({ kind: 'count', target: 3000, createdDay: TODAY });
    const [rec] = buildHistory({ habits: [water], entries: [entry(water, TODAY, 2999)], shieldEvents: [], today: TODAY });
    expect(rec).toMatchObject({ status: 'pending', scheduled: 1, done: 0 });
  });

  it('ignores deleted entries', () => {
    const h = habit({ createdDay: '2026-11-20' });
    const history = buildHistory({
      habits: [h],
      entries: [entry(h, '2026-11-20', 1, { deletedAt: 5 })],
      shieldEvents: [],
      today: TODAY,
    });
    expect(history[0]!.status).toBe('missed');
  });

  it('freezes a missed day only when a shield is available', () => {
    const h = habit({ createdDay: '2026-11-18' });
    const history = buildHistory({
      habits: [h],
      entries: [entry(h, '2026-11-18'), entry(h, '2026-11-21')],
      // Everyone starts with one shield; the second use has nothing to spend.
      shieldEvents: [shield('2026-11-19'), shield('2026-11-20')],
      today: TODAY,
    });
    expect(history.map((r) => r.status)).toEqual(['complete', 'frozen', 'missed', 'complete']);
  });
});

describe('computeStreak', () => {
  it('counts consecutive complete days and does not break on a pending today', () => {
    const h = habit();
    const result = computeStreak({
      habits: [h],
      entries: doneRange(h, '2026-11-08', '2026-11-20'),
      shieldEvents: [],
      today: TODAY,
    });
    expect(result).toMatchObject({ current: 13, atRisk: false, todayComplete: false });
  });

  it('includes today once it is complete', () => {
    const h = habit();
    const result = computeStreak({ habits: [h], entries: doneRange(h, '2026-11-08', TODAY), shieldEvents: [], today: TODAY });
    expect(result).toMatchObject({ current: 14, todayComplete: true });
  });

  it('skips rest days and frozen days without adding to the streak', () => {
    const h = habit({ scheduleDays: 0b0011111, createdDay: '2026-11-02' }); // weekdays
    const entries = doneRange(h, '2026-11-09', '2026-11-20').filter((e) => e.day !== '2026-11-18');
    const result = computeStreak({ habits: [h], entries, shieldEvents: [shield('2026-11-18')], today: TODAY });
    // Nov 9–20 weekdays = 10, minus the frozen Wednesday = 9
    expect(result.current).toBe(9);
    expect(result.atRisk).toBe(false);
  });

  it('flags a missed yesterday as at risk and reports the streak it would save', () => {
    const h = habit();
    const result = computeStreak({ habits: [h], entries: doneRange(h, '2026-11-06', '2026-11-19'), shieldEvents: [], today: TODAY });
    expect(result).toMatchObject({ current: 0, atRisk: true, streakIfRecovered: 14, missedDay: '2026-11-20' });
  });

  it('is broken (not at risk) after two missed days', () => {
    const h = habit();
    const result = computeStreak({ habits: [h], entries: doneRange(h, '2026-11-06', '2026-11-18'), shieldEvents: [], today: TODAY });
    expect(result).toMatchObject({ current: 0, atRisk: false });
  });

  it('a late recovery log for yesterday restores the streak', () => {
    const h = habit();
    const entries = [
      ...doneRange(h, '2026-11-06', '2026-11-19'),
      entry(h, '2026-11-20', 1, { source: 'recovery' }),
    ];
    const result = computeStreak({ habits: [h], entries, shieldEvents: [], today: TODAY });
    expect(result).toMatchObject({ current: 15, atRisk: false });
  });

  it('reports the best streak across history', () => {
    const h = habit();
    const entries = [...doneRange(h, '2026-10-01', '2026-10-20'), ...doneRange(h, '2026-11-15', '2026-11-20')];
    const result = computeStreak({ habits: [h], entries, shieldEvents: [], today: TODAY });
    expect(result.best).toBe(20);
    expect(result.current).toBe(6);
  });
});

describe('shieldLedger', () => {
  it('starts at one, earns one per 10 complete days, caps at three', () => {
    const h = habit({ createdDay: '2026-10-01' });
    const ledger = shieldLedger({ habits: [h], entries: doneRange(h, '2026-10-01', '2026-11-20'), shieldEvents: [], today: TODAY });
    // 51 complete days → 5 earned, capped at 3
    expect(ledger.balance).toBe(3);
    expect(ledger.earned).toBe(5);
  });

  it('subtracts used shields and reports days until the next one', () => {
    const h = habit({ createdDay: '2026-11-01' });
    const entries = doneRange(h, '2026-11-01', '2026-11-20').filter((e) => e.day !== '2026-11-05');
    const ledger = shieldLedger({ habits: [h], entries, shieldEvents: [shield('2026-11-05')], today: TODAY });
    // Nov 1–4: 4 complete; Nov 5 frozen (balance 1 → 0); Nov 6–20: 15 complete.
    // Frozen days keep the run: 4 + 15 = 19 → one shield earned at run 10.
    expect(ledger.used).toEqual(['2026-11-05']);
    expect(ledger.balance).toBe(1);
    expect(ledger.nextShieldIn).toBe(1);
  });

  it('missed days reset progress toward the next shield', () => {
    const h = habit({ createdDay: '2026-11-01' });
    const entries = doneRange(h, '2026-11-01', '2026-11-20').filter((e) => e.day !== '2026-11-15');
    const ledger = shieldLedger({ habits: [h], entries, shieldEvents: [], today: TODAY });
    // run resets after Nov 15; Nov 16–20 = 5 → 5 more needed
    expect(ledger.nextShieldIn).toBe(5);
  });
});

describe('habitStreak', () => {
  it('counts scheduled days the habit was met, skipping unscheduled and frozen days', () => {
    const h = habit({ scheduleDays: 0b0010101, createdDay: '2026-11-01' }); // Mon, Wed, Fri
    const entries = [entry(h, '2026-11-09'), entry(h, '2026-11-11'), entry(h, '2026-11-13'), entry(h, '2026-11-16'), entry(h, '2026-11-20')];
    // Nov 18 (Wed) frozen by a shield
    expect(habitStreak(h, { habits: [h], entries, shieldEvents: [shield('2026-11-18')], today: TODAY })).toBe(5);
  });
});

describe('recoveryState', () => {
  it('lists the habits still missing for yesterday', () => {
    const a = habit({ id: '00000000-0000-4000-8000-00000000000a', name: 'Read' });
    const b = habit({ id: '00000000-0000-4000-8000-00000000000b', name: 'Walk', kind: 'steps', target: 10000 });
    const yesterday = addDays(TODAY, -1);
    const state = recoveryState({
      habits: [a, b],
      entries: [...doneRange(a, '2026-11-01', yesterday), ...doneRange(b, '2026-11-01', addDays(yesterday, -1)), entry(b, yesterday, 6800)],
      shieldEvents: [],
      today: TODAY,
    });
    expect(state.active).toBe(true);
    expect(state.day).toBe(yesterday);
    expect(state.missing).toEqual([{ habitId: b.id, value: 6800, target: 10000 }]);
    expect(state.shieldsAvailable).toBe(2); // 19 complete days → 1 earned
  });

  it('is inactive when yesterday was complete', () => {
    const a = habit();
    const state = recoveryState({ habits: [a], entries: doneRange(a, '2026-11-15', '2026-11-20'), shieldEvents: [], today: TODAY });
    expect(state.active).toBe(false);
  });
});
