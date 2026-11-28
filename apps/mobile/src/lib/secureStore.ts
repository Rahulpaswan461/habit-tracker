import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keychain (iOS) / Keystore (Android) storage for the refresh token.
 * The web build exists only for development previews and falls back to
 * localStorage, which is NOT secure — never ship a web build that signs real users in.
 */
const opts = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const web = Platform.OS === 'web';

export const secureStore = {
  async get(key: string): Promise<string | null> {
    if (web) return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (web) return void globalThis.localStorage?.setItem(key, value);
    await SecureStore.setItemAsync(key, value, opts);
  },
  async remove(key: string): Promise<void> {
    if (web) return void globalThis.localStorage?.removeItem(key);
    await SecureStore.deleteItemAsync(key);
  },
};
