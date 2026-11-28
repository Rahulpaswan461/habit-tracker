/** A local calendar day, `YYYY-MM-DD`. */
export type Day = string;

export const CATEGORIES = ['fitness', 'hydration', 'mind', 'nutrition', 'sleep', 'recovery', 'custom'] as const;
export type Category = (typeof CATEGORIES)[number];

export const HABIT_KINDS = ['check', 'count', 'duration', 'steps'] as const;
export type HabitKind = (typeof HABIT_KINDS)[number];

export const TIMES_OF_DAY = ['morning', 'afternoon', 'evening', 'anytime'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const ENTRY_SOURCES = ['manual', 'health', 'recovery'] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];

/** Bit mask of weekdays: bit 0 = Monday … bit 6 = Sunday. 127 = every day. */
export type ScheduleMask = number;
export const EVERY_DAY: ScheduleMask = 127;
export const WEEKDAYS: ScheduleMask = 0b0011111;

export interface Habit {
  id: string;
  name: string;
  category: Category;
  kind: HabitKind;
  /** check: 1; count: units; duration: minutes; steps: steps. */
  target: number;
  unit: string | null;
  /** Quick-add step for count/duration habits, e.g. 250 (ml). */
  increment: number | null;
  scheduleDays: ScheduleMask;
  timeOfDay: TimeOfDay;
  /** `HH:MM` local time or null. */
  reminderTime: string | null;
  sortOrder: number;
  /** First day the habit counts. */
  createdDay: Day;
  /** Habit stops counting from this day (exclusive of earlier days). */
  archivedDay: Day | null;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Entry {
  /** `${habitId}:${day}` so the same habit/day merges across devices. */
  id: string;
  habitId: string;
  day: Day;
  value: number;
  source: EntrySource;
  updatedAt: number;
  deletedAt: number | null;
}

/** The user spent a shield to freeze `day`. */
export interface ShieldEvent {
  id: string;
  day: Day;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export type DayStatus = 'complete' | 'rest' | 'frozen' | 'pending' | 'missed';

export interface DayRecord {
  day: Day;
  status: DayStatus;
  scheduled: number;
  done: number;
}

export interface UserPrefs {
  stepGoal: number;
  activeMinutesGoal: number;
  /** `HH:MM` local time for the "streak at risk" nudge. */
  riskReminderTime: string;
  timezone: string;
}

export const DEFAULT_PREFS: UserPrefs = {
  stepGoal: 10000,
  activeMinutesGoal: 60,
  riskReminderTime: '20:30',
  timezone: 'UTC',
};

export interface User {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
  prefs: UserPrefs;
}

export const entryId = (habitId: string, day: Day) => `${habitId}:${day}`;
