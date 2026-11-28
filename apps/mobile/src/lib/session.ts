import { DEFAULT_PREFS, type User, type UserPrefs } from '@zenith/core';
import { create } from 'zustand';
import { wipeLocalData } from '../db/database';
import { getMeta, setMeta } from '../db/repo';
import { secureStore } from './secureStore';
import { ApiError, publicRequest, request, setTokenHooks, type AuthResponse } from './api';

const REFRESH_KEY = 'zenith.refreshToken';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: Status;
  user: User | null;
  onboarded: boolean;
  restore: () => Promise<void>;
  completeSignIn: (res: AuthResponse) => Promise<void>;
  setOnboarded: () => Promise<void>;
  /** 'saved' when the server confirmed it, 'offline' when kept on the phone to send later. */
  updateProfile: (patch: { displayName?: string | null; prefs?: Partial<UserPrefs> }) => Promise<'saved' | 'offline'>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;

/** Single-flight refresh so parallel 401s rotate the token only once. */
function refreshAccess(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const token = await secureStore.get(REFRESH_KEY);
      if (!token) return null;
      const res = await publicRequest<{ accessToken: string; refreshToken: string }>('/auth/refresh', { refreshToken: token });
      await secureStore.set(REFRESH_KEY, res.refreshToken);
      accessToken = res.accessToken;
      return accessToken;
    } catch (e) {
      // Offline: keep the session; only a real 401 signs the user out.
      if (e instanceof ApiError && e.status === 401) {
        await secureStore.remove(REFRESH_KEY);
        return null;
      }
      throw e;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function cacheUser(user: User | null) {
  await setMeta('user', user ? JSON.stringify(user) : null);
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  user: null,
  onboarded: false,

  async restore() {
    const [token, cached, onboarded] = await Promise.all([
      secureStore.get(REFRESH_KEY),
      getMeta('user'),
      getMeta('onboarded'),
    ]);
    if (!token || !cached) {
      set({ status: 'signedOut', user: null });
      return;
    }
    // Signed in immediately from cache (works offline); refresh profile in the background.
    set({ status: 'signedIn', user: JSON.parse(cached) as User, onboarded: onboarded === '1' });
    void (async () => {
      try {
        // Send any profile change that failed earlier before reading the server copy.
        const pending = await getMeta('pendingProfile');
        if (pending) {
          await request('PATCH', '/me', JSON.parse(pending));
          await setMeta('pendingProfile', null);
        }
        const { user } = await request<{ user: User }>('GET', '/me');
        set({ user });
        await cacheUser(user);
      } catch {
        // Offline: keep the cached profile.
      }
    })();
  },

  async completeSignIn(res) {
    accessToken = res.accessToken;
    await secureStore.set(REFRESH_KEY, res.refreshToken);
    await cacheUser(res.user);
    const onboarded = !res.isNewUser || (await getMeta('onboarded')) === '1';
    if (onboarded) await setMeta('onboarded', '1');
    set({ status: 'signedIn', user: res.user, onboarded });
  },

  async setOnboarded() {
    await setMeta('onboarded', '1');
    set({ onboarded: true });
  },

  async updateProfile(patch) {
    const current = get().user;
    if (!current) return 'offline';
    // Optimistic local update, then server.
    const optimistic: User = {
      ...current,
      displayName: patch.displayName !== undefined ? patch.displayName : current.displayName,
      prefs: { ...DEFAULT_PREFS, ...current.prefs, ...patch.prefs },
    };
    set({ user: optimistic });
    await cacheUser(optimistic);
    try {
      const { user } = await request<{ user: User }>('PATCH', '/me', patch);
      set({ user });
      await cacheUser(user);
      return 'saved';
    } catch {
      // Kept locally and retried on next launch.
      const prev = await getMeta('pendingProfile');
      const merged = { ...(prev ? JSON.parse(prev) : {}), ...patch };
      if (patch.prefs) merged.prefs = { ...(prev ? JSON.parse(prev).prefs : {}), ...patch.prefs };
      await setMeta('pendingProfile', JSON.stringify(merged));
      return 'offline';
    }
  },

  async signOut() {
    // Ends the Supabase session on the server (best effort; works offline too).
    if (accessToken) await Promise.race([request('POST', '/auth/logout').catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    await secureStore.remove(REFRESH_KEY);
    accessToken = null;
    await wipeLocalData();
    set({ status: 'signedOut', user: null, onboarded: false });
  },

  async deleteAccount() {
    await request('DELETE', '/me');
    await secureStore.remove(REFRESH_KEY);
    accessToken = null;
    await wipeLocalData();
    set({ status: 'signedOut', user: null, onboarded: false });
  },
}));

setTokenHooks({
  getAccess: () => accessToken,
  refresh: refreshAccess,
  onAuthLost: () => {
    if (useSession.getState().status === 'signedIn') void useSession.getState().signOut();
  },
});

export const prefsOf = (user: User | null): UserPrefs => ({ ...DEFAULT_PREFS, ...user?.prefs });
