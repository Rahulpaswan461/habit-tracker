import {
  computeStreak,
  recoveryState,
  shieldLedger,
  toDay,
  type Day,
  type Entry,
  type Habit,
  type RecoveryState,
  type ShieldEvent,
  type ShieldLedger,
  type StreakInput,
  type StreakResult,
} from '@zenith/core';
import { create } from 'zustand';
import { onDbChange } from '../db/events';
import { listEntries, listHabits, listHealth, listShieldEvents, type HealthDay } from '../db/repo';

export interface DataState {
  ready: boolean;
  today: Day;
  habits: Habit[];
  entries: Entry[];
  shields: ShieldEvent[];
  health: HealthDay[];
  input: StreakInput;
  streak: StreakResult;
  ledger: ShieldLedger;
  recovery: RecoveryState;
  /** `habitId:day` → value */
  values: Map<string, number>;
  load: () => Promise<void>;
}

function derive(habits: Habit[], entries: Entry[], shields: ShieldEvent[], today: Day) {
  const input: StreakInput = { habits, entries, shieldEvents: shields, today };
  const values = new Map<string, number>();
  for (const e of entries) values.set(`${e.habitId}:${e.day}`, e.value);
  return { input, values, streak: computeStreak(input), ledger: shieldLedger(input), recovery: recoveryState(input) };
}

const empty = derive([], [], [], toDay());

/** All local data plus derived streaks. Reloads whenever the local DB changes. */
export const useData = create<DataState>((set) => ({
  ready: false,
  today: toDay(),
  habits: [],
  entries: [],
  shields: [],
  health: [],
  ...empty,
  async load() {
    const today = toDay();
    const [habits, entries, shields, health] = await Promise.all([listHabits(), listEntries(), listShieldEvents(), listHealth()]);
    set({ ready: true, today, habits, entries, shields, health, ...derive(habits, entries, shields, today) });
  },
}));

let queued = false;
onDbChange(() => {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    void useData.getState().load();
  });
});

export const valueOf = (s: Pick<DataState, 'values'>, habitId: string, day: Day) => s.values.get(`${habitId}:${day}`) ?? 0;
