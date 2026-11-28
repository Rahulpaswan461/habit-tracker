import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Avatar, Card, Group, Icon, ListRow, Screen, ScreenHeader, Text } from '../../components/ui';
import { WEB_URL } from '../../config';
import { getMeta, setMeta } from '../../db/repo';
import { useData } from '../../hooks/useData';
import { refreshReminders, useUi } from '../../lib/actions';
import { exportCsv } from '../../lib/export';
import { formatNumber } from '../../lib/format';
import { connectHealth, disconnectHealth, health, isHealthConnected, syncHealth } from '../../lib/health';
import { notificationsAllowed, requestNotifications, sendTestReminder } from '../../lib/notifications';
import { isExpoGo, isWeb } from '../../lib/runtime';
import { prefsOf, useSession } from '../../lib/session';
import { syncNow } from '../../sync/engine';
import { colors, fonts, radius, space } from '../../theme/tokens';

const REMINDER_TIMES = ['19:00', '20:00', '20:30', '21:00', '22:00'];

/** Cross-platform confirm (Alert does nothing on web). */
function confirm(title: string, message: string, action: string, onYes: () => void, destructive = false) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}

export default function Profile() {
  const user = useSession((s) => s.user);
  const prefs = prefsOf(user);
  const { streak, ledger, habits } = useData();
  const [healthOn, setHealthOn] = useState(false);
  const [notifOn, setNotifOn] = useState(false);
  const [lockOn, setLockOn] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void (async () => {
      setHealthOn(await isHealthConnected());
      setNotifOn(await notificationsAllowed().catch(() => false));
      setLockOn((await getMeta('appLock')) === '1');
      setLastSync(await getMeta('lastSyncedAt'));
    })();
  }, []);

  const update = useSession.getState().updateProfile;
  const memberSince = user ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '';
  const active = habits.filter((h) => !h.archivedDay);
  const archived = habits.filter((h) => h.archivedDay);

  const toast = useUi.getState().showToast;
  const healthNeedsApp = isExpoGo || isWeb;

  const toggleHealth = async (on: boolean) => {
    if (healthNeedsApp) {
      Alert.alert(`${health.name} needs the installed app`, 'Expo Go cannot read health data.');
      return;
    }
    if (!on) {
      await disconnectHealth();
      setHealthOn(false);
      return;
    }
    const ok = await connectHealth().catch(() => false);
    setHealthOn(ok);
    if (ok) {
      await syncHealth(useData.getState().habits).catch(() => {});
      toast(`${health.name} connected`);
    } else Alert.alert(`${health.name} is not available`, `Open ${health.name}, allow Zenith to read steps, then try again.`);
  };

  const toggleNotifications = async (on: boolean) => {
    if (!on) {
      Alert.alert('Turn off in Settings', 'Manage notifications in phone settings.');
      return;
    }
    const res = await requestNotifications();
    setNotifOn(res.ok);
    if (res.ok) {
      await refreshReminders();
      toast('Reminders are on');
    } else Alert.alert('Reminders are off', res.message);
  };

  const testReminder = async () => {
    const res = await sendTestReminder();
    if (res.ok) {
      setNotifOn(true);
      toast('Test reminder in 3 seconds');
    } else Alert.alert('Could not send a test reminder', res.message);
  };

  const toggleLock = async (on: boolean) => {
    if (on) {
      const [hasHw, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
      if (!hasHw || !enrolled) {
        Alert.alert('Not available', 'Set up Face ID, fingerprint or a passcode first.');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on app lock' });
      if (!res.success) return;
    }
    await setMeta('appLock', on ? '1' : null);
    setLockOn(on);
  };

  const sync = async () => {
    setSyncing(true);
    await syncNow();
    setLastSync(await getMeta('lastSyncedAt'));
    setSyncing(false);
  };

  /** Save a preference and say whether it reached your account. */
  const savePref = async (patch: Parameters<typeof update>[0]['prefs'], label: string) => {
    const result = await update({ prefs: patch });
    toast(result === 'saved' ? `${label} saved` : `${label} saved. Syncs when online.`);
  };
  const stepGoal = (delta: number) => savePref({ stepGoal: Math.min(50000, Math.max(1000, prefs.stepGoal + delta)) }, `Step goal ${formatNumber(Math.min(50000, Math.max(1000, prefs.stepGoal + delta)))}`);
  const activeGoal = (delta: number) => savePref({ activeMinutesGoal: Math.min(300, Math.max(10, prefs.activeMinutesGoal + delta)) }, `Active goal ${Math.min(300, Math.max(10, prefs.activeMinutesGoal + delta))} min`);

  return (
    <Screen>
      <ScreenHeader title="Profile" />

      <Card style={st.me}>
        <Avatar name={user?.displayName ?? user?.email} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <NameField key={user?.id ?? 'me'} saved={user?.displayName ?? ''} onSave={(displayName) => update({ displayName })} />
          <Text variant="bodySm" color={colors.textMuted} numberOfLines={1}>
            {user?.email ?? 'Signed in'}
          </Text>
          <Text variant="caption" color={colors.textFaint}>
            Member since {memberSince}
          </Text>
        </View>
      </Card>

      <Card style={st.stats}>
        <Stat icon="fire" color={colors.amber} value={streak.atRisk ? streak.streakIfRecovered : streak.current} label="Current streak" />
        <View style={st.divider} />
        <Stat icon="trophy-outline" color={colors.lime} value={streak.best} label="Best streak" />
        <View style={st.divider} />
        <Stat icon="shield-outline" color={colors.cyan} value={ledger.balance} label="Shields" />
      </Card>

      <Group title="Daily goals">
        <ListRow icon="walk" color={colors.orange} title="Steps" right={<Stepper value={formatNumber(prefs.stepGoal)} onMinus={() => stepGoal(-1000)} onPlus={() => stepGoal(1000)} label="step goal" />} />
        <ListRow icon="timer-outline" color={colors.cyan} title="Active minutes" right={<Stepper value={`${prefs.activeMinutesGoal}`} onMinus={() => activeGoal(-5)} onPlus={() => activeGoal(5)} label="active minutes goal" />} />
      </Group>

      <Group
        title="Reminders"
        footer="Habit reminders, plus an evening check-in if habits are still open."
      >
        <ListRow icon="bell-outline" color={colors.amber} title="Allow reminders" detail={notifOn ? 'On' : 'Off'} right={<Toggle value={notifOn} onChange={toggleNotifications} label="Allow reminders" />} />
        {notifOn ? (
          <View style={st.times}>
            <Text variant="bodySm" color={colors.textMuted}>
              Evening check-in
            </Text>
            <View style={st.timeRow}>
              {REMINDER_TIMES.map((t) => (
                <Pressable
                  key={t}
                  onPress={async () => {
                    await savePref({ riskReminderTime: t }, `Evening check-in at ${t}`);
                    await refreshReminders();
                  }}
                  style={[st.time, prefs.riskReminderTime === t && st.timeOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: prefs.riskReminderTime === t }}
                >
                  <Text variant="label" color={prefs.riskReminderTime === t ? colors.white : colors.textMuted}>
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        <ListRow icon="bell-ring-outline" color={colors.violet} title="Send a test reminder" detail="Check notifications work" onPress={testReminder} />
      </Group>

      <Group
        title="Health data"
        footer={
          healthNeedsApp
            ? 'Needs the installed app. Reads steps and active minutes only.'
            : 'Reads steps and active minutes only.'
        }
      >
        <ListRow
          icon="heart-pulse"
          color={colors.red}
          title={health.name}
          detail={healthNeedsApp ? 'Needs the installed app' : healthOn ? 'Connected' : 'Not connected'}
          right={healthNeedsApp ? <Icon name="information-outline" color={colors.textMuted} /> : <Toggle value={healthOn} onChange={toggleHealth} label={health.name} />}
          onPress={healthNeedsApp ? () => toggleHealth(true) : undefined}
        />
      </Group>

      <Group title="Help">
        <ListRow
          icon="play-circle-outline"
          color={colors.violet}
          title="How Zenith works"
          detail="Replay on Today"
          onPress={async () => {
            await setMeta('introDismissed', null);
            router.push('/today');
          }}
        />
      </Group>

      <Group title="Habits">
        <ListRow icon="view-list-outline" color={colors.violet} title="Manage habits" detail={`${active.length} active${archived.length ? `, ${archived.length} archived` : ''}`} onPress={() => router.push('/habits')} />
        <ListRow icon="bookshelf" color={colors.green} title="Habit library" detail="Ready-made habits" onPress={() => router.push('/library')} />
      </Group>

      <Group title="Privacy and data">
        <ListRow icon="lock-outline" color={colors.violet} title="App lock" detail="Face ID or fingerprint" right={<Toggle value={lockOn} onChange={toggleLock} label="App lock" />} />
        <ListRow icon="cloud-sync-outline" color={colors.cyan} title={syncing ? 'Syncing…' : 'Sync now'} detail={lastSync ? `Last synced ${new Date(Number(lastSync)).toLocaleString()}` : 'Not synced yet'} onPress={sync} />
        <ListRow icon="download-outline" color={colors.green} title="Export my data" detail="CSV file" onPress={() => exportCsv().catch(() => Alert.alert('Export failed', 'Try again in a moment.'))} />
        <ListRow icon="file-document-outline" color={colors.textMuted} title="Privacy policy" onPress={() => void WebBrowser.openBrowserAsync(`${WEB_URL}/privacy`)} />
      </Group>

      <Group title="Account">
        <ListRow icon="logout" title="Sign out" onPress={() => confirm('Sign out?', 'Your data stays in your account.', 'Sign out', () => void useSession.getState().signOut())} />
        <ListRow
          icon="delete-outline"
          title="Delete account"
          destructive
          onPress={() =>
            confirm(
              'Delete your account?',
              'Your habits and history are deleted everywhere. This cannot be undone.',
              'Delete forever',
              () => void useSession.getState().deleteAccount().catch(() => Alert.alert('Could not delete', 'Check your connection and try again.')),
              true,
            )
          }
        />
      </Group>

      <Text variant="caption" color={colors.textFaint} style={{ textAlign: 'center' }}>
        Zenith {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  );
}

/** Editable name with an explicit Save and a visible result. */
function NameField({ saved, onSave }: { saved: string; onSave: (name: string) => Promise<'saved' | 'offline'> }) {
  const [name, setName] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const trimmed = name.trim();
  const changed = trimmed.length > 0 && trimmed !== saved;

  const commit = async () => {
    if (!changed || status === 'saving') return;
    setStatus('saving');
    const result = await onSave(trimmed);
    setStatus(result);
    useUi.getState().showToast(result === 'saved' ? 'Name saved' : 'Name saved. Syncs when online.');
    setTimeout(() => setStatus((s) => (s === 'saving' ? s : 'idle')), 3000);
  };

  return (
    <View style={{ gap: 4 }}>
      <View style={st.nameRow}>
        <TextInput
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (status !== 'saving') setStatus('idle');
          }}
          onSubmitEditing={commit}
          returnKeyType="done"
          placeholder="Add your name"
          placeholderTextColor={colors.textFaint}
          style={st.name}
          maxLength={60}
          accessibilityLabel="Your name"
        />
        {changed && status !== 'saving' ? (
          <Pressable onPress={commit} style={st.saveBtn} accessibilityRole="button" accessibilityLabel="Save name" hitSlop={6}>
            <Text variant="label" color={colors.white}>
              Save
            </Text>
          </Pressable>
        ) : null}
      </View>
      {status !== 'idle' ? (
        <View style={st.status} accessibilityLiveRegion="polite">
          <Icon
            name={status === 'saving' ? 'progress-clock' : status === 'saved' ? 'check-circle' : 'cloud-off-outline'}
            size={14}
            color={status === 'saved' ? colors.lime : colors.textMuted}
          />
          <Text variant="caption" color={status === 'saved' ? colors.lime : colors.textMuted}>
            {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved to your account' : 'Saved. Syncs when online'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ icon, color, value, label }: { icon: Parameters<typeof Icon>[0]['name']; color: string; value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name={icon} size={16} color={color} />
        <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </Text>
      </View>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.violet, false: colors.cardHigh }} thumbColor={colors.white} accessibilityLabel={label} />;
}

function Stepper({ value, onMinus, onPlus, label }: { value: string; onMinus: () => void; onPlus: () => void; label: string }) {
  return (
    <View style={st.stepper}>
      <Pressable onPress={onMinus} style={st.stepBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Lower ${label}`}>
        <Icon name="minus" size={16} />
      </Pressable>
      <Text variant="label" style={{ minWidth: 54, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Pressable onPress={onPlus} style={st.stepBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Raise ${label}`}>
        <Icon name="plus" size={16} />
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  name: { flex: 1, minWidth: 0, width: '100%', color: colors.text, fontFamily: fonts.semibold, fontSize: 18, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  saveBtn: { paddingHorizontal: 14, minHeight: 36, borderRadius: radius.pill, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stats: { flexDirection: 'row', paddingVertical: space.lg },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardHigh },
  times: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm },
  timeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  time: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.cardHigh },
  timeOn: { backgroundColor: colors.violet },
});
