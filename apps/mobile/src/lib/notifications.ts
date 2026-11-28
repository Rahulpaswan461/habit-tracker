import { addDays, isScheduled, parseDay, toDay, type Habit, type UserPrefs } from '@zenith/core';
// eslint-plugin-import cannot follow expo-notifications' `export *` of its .types modules;
// the enums used below exist at runtime and are checked by tsc.
/* eslint-disable import/namespace */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let channelReady: boolean | null = null;

/**
 * Create Zenith's Android channel once. Some environments (Expo Go on certain Android
 * versions) reject this natively; then reminders use Android's default channel instead.
 */
export async function ensureChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (channelReady !== null) return channelReady;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Habit reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    channelReady = true;
  } catch (e) {
    console.warn('[reminders] custom channel unavailable, using the default channel', e);
    channelReady = false;
  }
  return channelReady;
}

/** Channel to schedule on, or undefined to let Android use its default channel. */
async function channelId(): Promise<string | undefined> {
  return (await ensureChannel()) ? CHANNEL : undefined;
}

/** Whether this phone lets Zenith show notifications. Never throws. */
export async function notificationsAllowed(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const s = await Notifications.getPermissionsAsync();
    return s.granted || s.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false;
  }
}

export type PermissionResult = { ok: true } | { ok: false; reason: 'denied' | 'unsupported' | 'error'; message: string };

/** Ask for permission. Returns a reason instead of throwing, so the screen can explain it. */
export async function requestNotifications(): Promise<PermissionResult> {
  if (Platform.OS === 'web') return { ok: false, reason: 'unsupported', message: 'Reminders work in the phone app, not in a browser.' };
  try {
    await ensureChannel();
    if (await notificationsAllowed()) return { ok: true };
    const s = await Notifications.requestPermissionsAsync();
    if (s.granted || s.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return { ok: true };
    return {
      ok: false,
      reason: 'denied',
      message: s.canAskAgain === false ? 'Notifications are turned off for this app. Turn them on in your phone settings.' : 'Notifications were not allowed.',
    };
  } catch (e) {
    console.warn('[reminders] permission request failed', e);
    return { ok: false, reason: 'error', message: `Your phone did not allow it: ${(e as Error).message ?? 'unknown error'}` };
  }
}

/** Show a reminder in a few seconds, so people can check that notifications work. */
export async function sendTestReminder(): Promise<PermissionResult> {
  const allowed = await requestNotifications();
  if (!allowed.ok) return allowed;
  const channel = await channelId();
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Zenith reminders are on', body: 'This is what a habit reminder looks like.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: channel },
    });
    return { ok: true };
  } catch (e) {
    console.warn('[reminders] test reminder failed', e);
    return { ok: false, reason: 'error', message: `Could not schedule it: ${(e as Error).message ?? 'unknown error'}` };
  }
}

const at = (day: string, hhmm: string) => {
  const d = parseDay(day);
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  d.setHours(h, m, 0, 0);
  return d;
};

/**
 * Rebuild every scheduled reminder from current state. Called on launch,
 * after habit edits, and when the day becomes complete.
 *  - per-habit daily reminders
 *  - "streak at risk" nudge each evening for the next 7 days, skipped today if done
 *  - morning recovery nudge when yesterday can still be saved
 */
export async function rescheduleReminders(opts: {
  habits: Habit[];
  prefs: UserPrefs;
  todayComplete: boolean;
  streak: number;
  recoveryActive: boolean;
}) {
  if (!(await notificationsAllowed())) return;
  const channel = await channelId();
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.warn('[reminders] could not reset reminders', e);
    return;
  }
  const now = Date.now();
  const today = toDay();

  for (const h of opts.habits) {
    if (!h.reminderTime || h.archivedDay || h.deletedAt) continue;
    const [hour, minute] = h.reminderTime.split(':').map(Number) as [number, number];
    // Weekday-only habits get one weekly trigger per scheduled day.
    if (h.scheduleDays === 127) {
      await Notifications.scheduleNotificationAsync({
        content: { title: h.name, body: 'Time for this one. A small win counts.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: channel },
      });
    } else {
      for (let i = 0; i < 7; i++) {
        if (!(h.scheduleDays & (1 << i))) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: h.name, body: 'Time for this one. A small win counts.' },
          // expo weekday: 1 = Sunday … 7 = Saturday; ours: 0 = Monday … 6 = Sunday
          trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: ((i + 1) % 7) + 1, hour, minute, channelId: channel },
        });
      }
    }
  }

  for (let i = 0; i < 7; i++) {
    const day = addDays(today, i);
    if (i === 0 && opts.todayComplete) continue;
    if (!opts.habits.some((h) => isScheduled(h, day))) continue;
    const when = at(day, opts.prefs.riskReminderTime);
    if (when.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: opts.streak > 0 ? `Keep your ${opts.streak}-day streak` : 'Finish today strong',
        body: 'A few habits are still open. Close them out before midnight.',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: channel },
    });
  }

  if (opts.recoveryActive) {
    const when = at(today, '09:00');
    if (when.getTime() > now) {
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Yesterday can still be saved', body: 'Log what you did or use a shield before midnight.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: channel },
      });
    }
  }
}
