import type { HealthAdapter } from './types';
import { dayBounds } from './types';

type HK = typeof import('@kingstinct/react-native-healthkit');

/** Loaded lazily so Expo Go (which lacks the native module) doesn't crash at import. */
function load(): HK | null {
  try {
    // Lazy require: this native module is absent in Expo Go; loading it on demand keeps the app booting there.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@kingstinct/react-native-healthkit') as HK;
  } catch {
    return null;
  }
}

const STEPS = 'HKQuantityTypeIdentifierStepCount' as const;
const ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned' as const;
const EXERCISE = 'HKQuantityTypeIdentifierAppleExerciseTime' as const;

export const health: HealthAdapter = {
  name: 'Apple Health',
  async isAvailable() {
    const hk = load();
    try {
      return hk ? await hk.isHealthDataAvailableAsync() : false;
    } catch {
      return false;
    }
  },
  async requestAccess() {
    const hk = load();
    if (!hk) return false;
    try {
      // HealthKit never reveals whether read access was granted; a resolved request is the best signal.
      await hk.requestAuthorization({ toRead: [STEPS, ENERGY, EXERCISE] });
      return true;
    } catch {
      return false;
    }
  },
  async readDay(day) {
    const hk = load();
    if (!hk) return null;
    const { start, end } = dayBounds(day);
    const sum = async (id: typeof STEPS | typeof ENERGY | typeof EXERCISE, unit: string) => {
      try {
        const res = await hk.queryStatisticsForQuantity(id, ['cumulativeSum'], {
          filter: { date: { startDate: start, endDate: end } },
          unit: unit as never,
        });
        return res.sumQuantity?.quantity ?? 0;
      } catch {
        return 0;
      }
    };
    const [steps, activeKcal, activeMinutes] = await Promise.all([sum(STEPS, 'count'), sum(ENERGY, 'kcal'), sum(EXERCISE, 'min')]);
    return { steps: Math.round(steps), activeKcal: Math.round(activeKcal), activeMinutes: Math.round(activeMinutes) };
  },
};
