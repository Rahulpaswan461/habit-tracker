import type { Day } from '@zenith/core';

export interface HealthTotals {
  steps: number;
  activeKcal: number;
  activeMinutes: number;
}

export interface HealthAdapter {
  /** Human name of the platform store, e.g. "Apple Health". */
  name: string;
  isAvailable(): Promise<boolean>;
  requestAccess(): Promise<boolean>;
  readDay(day: Day): Promise<HealthTotals | null>;
}

/** Local midnight to midnight for a day. */
export function dayBounds(day: Day): { start: Date; end: Date } {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return { start: new Date(y, m - 1, d, 0, 0, 0, 0), end: new Date(y, m - 1, d + 1, 0, 0, 0, 0) };
}
