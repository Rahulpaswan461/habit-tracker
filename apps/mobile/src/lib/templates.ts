import { EVERY_DAY, WEEKDAYS, type Category } from '@zenith/core';
import type { HabitDraft } from '../db/repo';

export interface Template extends HabitDraft {
  key: string;
  blurb: string;
}

const base = { reminderTime: null, scheduleDays: EVERY_DAY, unit: null, increment: null } as const;

/** Ready-made habits for onboarding and the habit library. */
export const TEMPLATES: Template[] = [
  // Fitness
  { ...base, key: 'steps', name: 'Walk 8,000 steps', blurb: 'Fills in from Health', category: 'fitness', kind: 'steps', target: 8000, unit: 'steps', timeOfDay: 'anytime' },
  { ...base, key: 'workout', name: 'Workout', blurb: 'Any training counts', category: 'fitness', kind: 'check', target: 1, timeOfDay: 'morning' },
  { ...base, key: 'run', name: 'Run 20 minutes', blurb: '+5 min per tap', category: 'fitness', kind: 'duration', target: 20, unit: 'min', increment: 5, timeOfDay: 'morning', scheduleDays: 0b0010101 },
  { ...base, key: 'pushups', name: '30 push-ups', blurb: '+10 per tap', category: 'fitness', kind: 'count', target: 30, unit: 'reps', increment: 10, timeOfDay: 'anytime' },
  // Hydration
  { ...base, key: 'water', name: 'Drink 2,500 ml water', blurb: '+250 ml per tap', category: 'hydration', kind: 'count', target: 2500, unit: 'ml', increment: 250, timeOfDay: 'anytime' },
  { ...base, key: 'morning-water', name: 'Glass of water on waking', blurb: 'One tap when done', category: 'hydration', kind: 'check', target: 1, timeOfDay: 'morning' },
  // Mind
  { ...base, key: 'read', name: 'Read 20 minutes', blurb: '+5 min per tap', category: 'mind', kind: 'duration', target: 20, unit: 'min', increment: 5, timeOfDay: 'evening' },
  { ...base, key: 'meditate', name: 'Meditate 10 minutes', blurb: 'Calm, focused mind', category: 'mind', kind: 'duration', target: 10, unit: 'min', increment: 5, timeOfDay: 'morning' },
  { ...base, key: 'journal', name: 'Write in a journal', blurb: 'A few lines is enough', category: 'mind', kind: 'check', target: 1, timeOfDay: 'evening' },
  { ...base, key: 'deep-work', name: 'Deep work 90 minutes', blurb: 'No phone, one task', category: 'mind', kind: 'duration', target: 90, unit: 'min', increment: 30, timeOfDay: 'morning', scheduleDays: WEEKDAYS },
  { ...base, key: 'learn', name: 'Learn something new', blurb: 'Course, language, skill', category: 'mind', kind: 'duration', target: 15, unit: 'min', increment: 5, timeOfDay: 'afternoon' },
  // Nutrition
  { ...base, key: 'sugar', name: 'No added sugar', blurb: 'One tap when done', category: 'nutrition', kind: 'check', target: 1, timeOfDay: 'anytime' },
  { ...base, key: 'veg', name: 'Eat 3 servings of vegetables', blurb: '+1 per tap', category: 'nutrition', kind: 'count', target: 3, unit: 'servings', increment: 1, timeOfDay: 'anytime' },
  { ...base, key: 'cook', name: 'Cook at home', blurb: 'Skip takeaway today', category: 'nutrition', kind: 'check', target: 1, timeOfDay: 'evening' },
  // Sleep
  { ...base, key: 'sleep', name: 'In bed by 11 pm', blurb: 'Protect your sleep', category: 'sleep', kind: 'check', target: 1, timeOfDay: 'evening' },
  { ...base, key: 'no-screens', name: 'No screens an hour before bed', blurb: 'Wind down properly', category: 'sleep', kind: 'check', target: 1, timeOfDay: 'evening' },
  // Recovery
  { ...base, key: 'stretch', name: 'Mobility 10 minutes', blurb: 'Joints and hips', category: 'recovery', kind: 'duration', target: 10, unit: 'min', increment: 5, timeOfDay: 'evening' },
  { ...base, key: 'outside', name: 'Time outside', blurb: '15 minutes of daylight', category: 'recovery', kind: 'duration', target: 15, unit: 'min', increment: 5, timeOfDay: 'afternoon' },
  // Custom
  { ...base, key: 'tidy', name: 'Tidy up for 10 minutes', blurb: 'Small daily reset', category: 'custom', kind: 'duration', target: 10, unit: 'min', increment: 5, timeOfDay: 'evening' },
  { ...base, key: 'call', name: 'Call a friend or family', blurb: 'Stay in touch', category: 'custom', kind: 'check', target: 1, timeOfDay: 'anytime', scheduleDays: 0b1000000 },
];

/** Library sections, in display order. */
export const LIBRARY_SECTIONS: { category: Category; title: string }[] = [
  { category: 'fitness', title: 'Move more' },
  { category: 'hydration', title: 'Drink more water' },
  { category: 'mind', title: 'Focus and learn' },
  { category: 'nutrition', title: 'Eat better' },
  { category: 'sleep', title: 'Sleep better' },
  { category: 'recovery', title: 'Recover and reset' },
  { category: 'custom', title: 'Everyday life' },
];

/** Onboarding shows a shorter list. */
export const STARTER_KEYS = ['steps', 'water', 'read', 'stretch', 'sugar', 'workout', 'meditate', 'sleep'];
