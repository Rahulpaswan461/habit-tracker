import { goalOf, milestoneFor, type Day, type Habit } from '@zenith/core';
import { create } from 'zustand';
import { addToEntry, setEntry, spendShield } from '../db/repo';
import { useData } from '../hooks/useData';
import { formatNumber } from './format';
import { haptic } from './haptics';
import { rescheduleReminders } from './notifications';
import { prefsOf, useSession } from './session';

/** Steps added per tap when Health isn't connected (e.g. in Expo Go). */
export const STEP_QUICK_ADD = 1000;

export interface Celebration {
  kind: 'day' | 'milestone' | 'recovered';
  streak: number;
}

interface UiState {
  celebration: Celebration | null;
  celebrate: (c: Celebration | null) => void;
  toast: { id: number; message: string } | null;
  showToast: (message: string) => void;
}
export const useUi = create<UiState>((set) => ({
  celebration: null,
  celebrate: (celebration) => set({ celebration }),
  toast: null,
  showToast: (message) => set({ toast: { id: Date.now(), message } }),
}));

const unitText = (h: Habit, n: number) => `${formatNumber(n)}${h.unit === 'ml' ? ' ml' : h.unit ? ` ${h.unit}` : ''}`;

export async function refreshReminders() {
  const { habits, streak, recovery } = useData.getState();
  await rescheduleReminders({
    habits,
    prefs: prefsOf(useSession.getState().user),
    todayComplete: streak.todayComplete,
    streak: streak.atRisk ? streak.streakIfRecovered : streak.current,
    recoveryActive: recovery.active,
  }).catch(() => {});
}

/** Run a write, then react to the day becoming complete. */
async function withCelebration(write: () => Promise<void>) {
  const before = useData.getState().streak;
  await write();
  await useData.getState().load();
  const after = useData.getState().streak;
  if (!before.todayComplete && after.todayComplete) {
    void haptic.success();
    const m = milestoneFor(after.current);
    useUi.getState().celebrate({ kind: m ? 'milestone' : 'day', streak: after.current });
    void refreshReminders();
  } else if (before.todayComplete && !after.todayComplete) {
    void refreshReminders();
  }
}

/** Tap on a habit card: toggle a check habit, or add one increment. */
export async function quickLog(h: Habit, day: Day, current: number) {
  void haptic.tap();
  await withCelebration(async () => {
    const toast = useUi.getState().showToast;
    if (h.kind === 'check') {
      await setEntry(h.id, day, current >= 1 ? 0 : 1);
      toast(current >= 1 ? `${h.name}: marked not done` : `${h.name}: done`);
    } else if (current >= goalOf(h) && h.kind !== 'steps' && !h.increment) {
      await setEntry(h.id, day, 0);
      toast(`${h.name}: reset to 0`);
    } else {
      const add = h.kind === 'steps' ? (h.increment ?? STEP_QUICK_ADD) : (h.increment ?? goalOf(h));
      const total = await addToEntry(h.id, day, add);
      toast(`Added ${unitText(h, add)} · ${formatNumber(total)} of ${formatNumber(goalOf(h))}`);
    }
  });
}

export async function logValue(h: Habit, day: Day, value: number) {
  await withCelebration(() => setEntry(h.id, day, value));
}

/** Save yesterday: log a missed habit late (marked as recovery). */
export async function recoverHabit(h: Habit, day: Day) {
  const before = useData.getState().recovery;
  await setEntry(h.id, day, goalOf(h), 'recovery');
  await useData.getState().load();
  const after = useData.getState().recovery;
  if (before.active && !after.active) {
    void haptic.success();
    useUi.getState().celebrate({ kind: 'recovered', streak: useData.getState().streak.current });
    void refreshReminders();
  } else void haptic.tap();
}

/** Save yesterday with a shield. */
export async function freezeDay(day: Day) {
  await spendShield(day);
  await useData.getState().load();
  void haptic.success();
  useUi.getState().celebrate({ kind: 'recovered', streak: useData.getState().streak.current });
  void refreshReminders();
}
