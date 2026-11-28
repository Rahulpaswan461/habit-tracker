import { z } from 'zod';
import { isValidDay } from './dates';
import { CATEGORIES, ENTRY_SOURCES, HABIT_KINDS, TIMES_OF_DAY } from './types';

export const daySchema = z.string().refine(isValidDay, 'Expected YYYY-MM-DD');
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');
const timestamp = z.number().int().nonnegative();
const uuid = z.string().uuid();

export const habitSchema = z.strictObject({
  id: uuid,
  name: z.string().trim().min(1).max(80),
  category: z.enum(CATEGORIES),
  kind: z.enum(HABIT_KINDS),
  target: z.number().positive().max(1_000_000),
  unit: z.string().max(16).nullable(),
  increment: z.number().positive().max(1_000_000).nullable(),
  scheduleDays: z.number().int().min(1).max(127),
  timeOfDay: z.enum(TIMES_OF_DAY),
  reminderTime: timeSchema.nullable(),
  sortOrder: z.number().int(),
  createdDay: daySchema,
  archivedDay: daySchema.nullable(),
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
});

export const entrySchema = z
  .strictObject({
    id: z.string().max(64),
    habitId: uuid,
    day: daySchema,
    value: z.number().min(0).max(10_000_000),
    source: z.enum(ENTRY_SOURCES),
    updatedAt: timestamp,
    deletedAt: timestamp.nullable(),
  })
  .refine((e) => e.id === `${e.habitId}:${e.day}`, { message: 'id must be habitId:day', path: ['id'] });

export const shieldEventSchema = z.strictObject({
  id: uuid,
  day: daySchema,
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
});

export const SYNC_BATCH_LIMIT = 500;

export const syncRequestSchema = z.strictObject({
  cursor: z.number().int().nonnegative(),
  changes: z.strictObject({
    habits: z.array(habitSchema).max(SYNC_BATCH_LIMIT).default([]),
    entries: z.array(entrySchema).max(SYNC_BATCH_LIMIT).default([]),
    shieldEvents: z.array(shieldEventSchema).max(SYNC_BATCH_LIMIT).default([]),
  }),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export const prefsSchema = z.strictObject({
  stepGoal: z.number().int().min(100).max(100_000),
  activeMinutesGoal: z.number().int().min(5).max(600),
  riskReminderTime: timeSchema,
  timezone: z.string().min(1).max(64),
});

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Fields a person edits in the habit form, validated with the same rules as sync. */
const habitFormSchema = habitSchema.pick({
  name: true,
  target: true,
  unit: true,
  increment: true,
  scheduleDays: true,
  reminderTime: true,
});

const FORM_MESSAGES: Record<string, string> = {
  name: 'Give the habit a name.',
  target: 'Daily goal must be a number above 0.',
  unit: 'Unit can be at most 16 characters.',
  increment: 'Quick add must be a number above 0.',
  scheduleDays: 'Pick at least one day.',
  reminderTime: 'Reminder time must look like 07:30.',
};

/** Returns a message for the first problem in a habit form, or null when it is valid. */
export function habitFormError(form: {
  name: string;
  target: number;
  unit: string | null;
  increment: number | null;
  scheduleDays: number;
  reminderTime: string | null;
}): string | null {
  const { name, target, unit, increment, scheduleDays, reminderTime } = form;
  const res = habitFormSchema.safeParse({ name, target, unit, increment, scheduleDays, reminderTime });
  if (res.success) return null;
  const field = String(res.error.issues[0]?.path[0] ?? '');
  return FORM_MESSAGES[field] ?? 'Check the highlighted fields and try again.';
}
