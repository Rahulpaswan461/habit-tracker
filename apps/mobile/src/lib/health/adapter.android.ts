import type { HealthAdapter } from './types';
import { dayBounds } from './types';

type HC = typeof import('react-native-health-connect');

function load(): HC | null {
  try {
    // Lazy require: this native module is absent in Expo Go; loading it on demand keeps the app booting there.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-health-connect') as HC;
  } catch {
    return null;
  }
}

const SDK_AVAILABLE = 3; // SdkAvailabilityStatus.SDK_AVAILABLE
const PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'ExerciseSession' },
] as const;

let initialized = false;
async function ready(hc: HC) {
  if (!initialized) initialized = await hc.initialize();
  return initialized;
}

export const health: HealthAdapter = {
  name: 'Health Connect',
  async isAvailable() {
    const hc = load();
    if (!hc) return false;
    try {
      return (await hc.getSdkStatus()) === SDK_AVAILABLE;
    } catch {
      return false;
    }
  },
  async requestAccess() {
    const hc = load();
    if (!hc) return false;
    try {
      if (!(await ready(hc))) return false;
      const granted = await hc.requestPermission([...PERMISSIONS] as never);
      return granted.some((p) => 'recordType' in p && p.recordType === 'Steps');
    } catch {
      return false;
    }
  },
  async readDay(day) {
    const hc = load();
    if (!hc) return null;
    try {
      if (!(await ready(hc))) return null;
      const { start, end } = dayBounds(day);
      const timeRangeFilter = { operator: 'between' as const, startTime: start.toISOString(), endTime: end.toISOString() };
      const safe = async <T,>(fn: () => Promise<T>, fallback: T) => {
        try {
          return await fn();
        } catch {
          return fallback;
        }
      };
      const [steps, kcal, exercise] = await Promise.all([
        safe(async () => (await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter })).COUNT_TOTAL, 0),
        safe(async () => (await hc.aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter })).ACTIVE_CALORIES_TOTAL.inKilocalories, 0),
        safe(async () => (await hc.aggregateRecord({ recordType: 'ExerciseSession', timeRangeFilter })).EXERCISE_DURATION_TOTAL.inSeconds, 0),
      ]);
      return { steps: Math.round(steps), activeKcal: Math.round(kcal), activeMinutes: Math.round(exercise / 60) };
    } catch {
      return null;
    }
  },
};
