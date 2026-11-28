import { Redirect } from 'expo-router';

/**
 * Landing route for the OAuth redirect. The browser session already handed the
 * URL to the sign-in screen; this only stops Android showing "unmatched route".
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
