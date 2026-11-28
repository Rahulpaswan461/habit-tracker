import { addDays, toDay, type Habit } from '@zenith/core';
import { getEntryValue, getMeta, notifyChanged, saveHealthDay, setEntry, setMeta } from '../../db/repo';
import { health } from './adapter';

export { health };

export async function isHealthConnected() {
  return (await getMeta('healthConnected')) === '1';
}

export async function connectHealth(): Promise<boolean> {
  if (!(await health.isAvailable())) return false;
  const ok = await health.requestAccess();
  await setMeta('healthConnected', ok ? '1' : null);
  return ok;
}

export async function disconnectHealth() {
  await setMeta('healthConnected', null);
}

/** Pull today's and yesterday's totals and fill in step habits. */
export async function syncHealth(habits: Habit[]) {
  if (!(await isHealthConnected())) return;
  const today = toDay();
  const stepHabits = habits.filter((h) => h.kind === 'steps' && h.deletedAt == null);
  let wrote = false;
  for (const day of [addDays(today, -1), today]) {
    const totals = await health.readDay(day);
    if (!totals) continue;
    await saveHealthDay({ day, ...totals });
    wrote = true;
    for (const h of stepHabits) {
      if (day < h.createdDay) continue;
      const current = await getEntryValue(h.id, day);
      // Never lower a value the user logged by hand.
      if (totals.steps > current) await setEntry(h.id, day, totals.steps, 'health', false);
    }
  }
  if (wrote) notifyChanged();
}
