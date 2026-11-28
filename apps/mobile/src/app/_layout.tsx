import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, LogBox } from 'react-native';
import { CelebrationModal } from '../components/Celebration';
import { LockGate } from '../components/LockGate';
import { Toast } from '../components/Toast';
import { initDb } from '../db/database';
import { setAfterWrite } from '../db/repo';
import { useData } from '../hooks/useData';
import { refreshReminders } from '../lib/actions';
import { initMonitoring, setMonitoringUser, wrapRoot } from '../lib/monitoring';
import { syncHealth } from '../lib/health';
import { useSession } from '../lib/session';
import { scheduleSync, syncNow } from '../sync/engine';
import { colors } from '../theme/tokens';

initMonitoring();
SplashScreen.preventAutoHideAsync().catch(() => {});

// Expo Go always prints these on import; Zenith only uses local notifications, which Expo Go supports.
LogBox.ignoreLogs(['`expo-notifications` functionality is not fully supported in Expo Go', '[expo-notifications] Push notifications']);

setAfterWrite(() => scheduleSync());

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.surface, primary: colors.violet, text: colors.text, border: colors.border },
};

/** Everything that should happen when the app opens or returns to the foreground. */
async function refreshAll() {
  await useData.getState().load();
  await syncNow();
  await syncHealth(useData.getState().habits).catch(() => {});
  await useData.getState().load();
  await refreshReminders();
}

function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const status = useSession((s) => s.status);
  const onboarded = useSession((s) => s.onboarded);
  const userId = useSession((s) => s.user?.id ?? null);

  useEffect(() => setMonitoringUser(userId), [userId]);

  useEffect(() => {
    void initDb().then(() => useSession.getState().restore());
  }, []);

  useEffect(() => {
    if (status !== 'signedIn') return;
    void refreshAll();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshAll();
    });
    return () => sub.remove();
  }, [status]);

  const ready = fontsLoaded && status !== 'loading';
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  const signedIn = status === 'signedIn';
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="habit/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="library" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="habits/[id]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="calendar" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="achievements" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="recovery" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack>
      {signedIn ? <Toast /> : null}
      {signedIn ? <CelebrationModal /> : null}
      {signedIn ? <LockGate /> : null}
    </ThemeProvider>
  );
}

export default wrapRoot(RootLayout);
