import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * In development the API runs on the same computer as Metro. Expo Go and dev
 * builds know Metro's address (`hostUri`, e.g. "192.168.1.20:8081"), so we reuse
 * its host. That works on a real phone over Wi-Fi, the emulator, and simulators.
 * The app talks only to the Zenith API; it holds no Supabase keys.
 */
function devApiUrl(): string {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000/v1`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000/v1' : 'http://localhost:4000/v1';
}

/** Set EXPO_PUBLIC_API_URL for staging/production builds. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL || devApiUrl();

/** Public web pages served by the API (privacy policy, account deletion). */
export const WEB_URL = API_URL.replace(/\/v1\/?$/, '');
