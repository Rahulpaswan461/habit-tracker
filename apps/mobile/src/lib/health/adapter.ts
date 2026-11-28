import type { HealthAdapter } from './types';

/** Fallback for web and unsupported platforms. Platform files override this. */
export const health: HealthAdapter = {
  name: 'Health',
  isAvailable: async () => false,
  requestAccess: async () => false,
  readDay: async () => null,
};
