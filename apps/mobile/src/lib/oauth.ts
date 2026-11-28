import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { publicRequest } from './api';

WebBrowser.maybeCompleteAuthSession();

export class OAuthCancelled extends Error {}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}

/**
 * Google sign-in in the system browser, run by Supabase Auth.
 * Works in Expo Go and in store builds (no native Google SDK).
 * The API builds the sign-in URL, so the app needs no Supabase keys.
 */
export async function signInWithGoogle(): Promise<OAuthTokens> {
  // exp://<ip>:8081/--/auth/callback in Expo Go; zenith://auth/callback in builds.
  const redirectTo = Linking.createURL('auth/callback');
  const { url } = await publicRequest<{ url: string }>('/auth/oauth/url', { provider: 'google', redirectTo });
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success') throw new OAuthCancelled();

  // Supabase returns the session in the URL fragment: #access_token=…&refresh_token=…
  const params = new URLSearchParams(result.url.split('#')[1] ?? result.url.split('?')[1] ?? '');
  const error = params.get('error_description') ?? params.get('error');
  if (error) throw new Error(error);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) throw new Error('Google sign-in returned no session.');
  const expiresIn = Number(params.get('expires_in')) || undefined;
  return { accessToken, refreshToken, expiresIn };
}
