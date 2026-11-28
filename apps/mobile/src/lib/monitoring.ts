import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

/**
 * Crash and error reporting (Sentry project: zenith-mobile). Off unless
 * EXPO_PUBLIC_SENTRY_DSN is set, so development without Sentry works unchanged.
 * Privacy: no IP addresses or emails are sent, only the account id. Replays
 * mask all text and images, so habit names never leave the phone.
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const monitoringEnabled = !!dsn;

export function initMonitoring() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: __DEV__ ? 'development' : 'production',
    release: Constants.expoConfig?.version,
    sendDefaultPii: false,
    // Every trace while developing, 10% in production.
    tracesSampleRate: __DEV__ ? 1.0 : 0.1,
    enableLogs: true,
    // Replays need the installed app (not Expo Go); recorded for 10% of sessions and every session with an error.
    integrations: [Sentry.mobileReplayIntegration({ maskAllText: true, maskAllImages: true, maskAllVectors: true })],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

/** Tag reports with the signed-in account id (never the email). */
export function setMonitoringUser(id: string | null) {
  if (!dsn) return;
  Sentry.setUser(id ? { id } : null);
}

export const wrapRoot = Sentry.wrap;
