import { Redirect } from 'expo-router';
import { useSession } from '../lib/session';

/** Entry point: send the user where their session says they belong. */
export default function Index() {
  const status = useSession((s) => s.status);
  const onboarded = useSession((s) => s.onboarded);
  if (status !== 'signedIn') return <Redirect href="/welcome" />;
  return <Redirect href={onboarded ? '/today' : '/onboarding'} />;
}
