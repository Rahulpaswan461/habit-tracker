import { EVERY_DAY, parseDay, WEEKDAY_NAMES, WEEKDAYS, type Day, type TimeOfDay } from '@zenith/core';

export const formatAmount = (n: number) =>
  n >= 10_000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : Math.round(n).toLocaleString('en-US');

export const formatNumber = (n: number) => Math.round(n).toLocaleString('en-US');

export const pct = (r: number | null | undefined) => (r == null ? '—' : `${Math.round(r * 100)}%`);

export const timeOfDayLabel = (t: TimeOfDay) =>
  ({ morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Any time' })[t];

export const TIME_ORDER: Record<TimeOfDay, number> = { morning: 0, afternoon: 1, evening: 2, anytime: 3 };

export const longDate = (day: Day) =>
  parseDay(day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

export const shortDate = (day: Day) => parseDay(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Time left until local midnight, e.g. "6h 42m". */
export function untilMidnight(now = new Date()) {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const mins = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

/** Hero line on Today: changes with progress so the screen feels alive. */
export function dayMood(done: number, total: number) {
  if (total === 0) return 'Rest Day';
  const r = done / total;
  if (r >= 1) return 'Day Complete';
  if (r >= 0.6) return 'In the Zone';
  if (r > 0) return 'Building Momentum';
  return 'Fresh Start';
}

/** "Every day", "Weekdays", "Weekends" or e.g. "Mon, Wed, Fri". */
export function scheduleText(mask: number) {
  if (mask === EVERY_DAY) return 'Every day';
  if (mask === WEEKDAYS) return 'Weekdays';
  if (mask === 0b1100000) return 'Weekends';
  return WEEKDAY_NAMES.filter((_, i) => mask & (1 << i)).map((d) => d.slice(0, 3)).join(', ');
}
