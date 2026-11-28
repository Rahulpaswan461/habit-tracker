import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Button, Card, GradientButton, Icon, IconTile, Screen, Text } from '../components/ui';
import { saveHabit } from '../db/repo';
import { useData } from '../hooks/useData';
import { connectHealth, health } from '../lib/health';
import { haptic } from '../lib/haptics';
import { requestNotifications } from '../lib/notifications';
import { useSession } from '../lib/session';
import { STARTER_KEYS, TEMPLATES } from '../lib/templates';
import { syncNow } from '../sync/engine';
import { alpha, categoryMeta, colors, fonts, radius, space } from '../theme/tokens';

const STARTERS = TEMPLATES.filter((t) => STARTER_KEYS.includes(t.key));

const MAX_PICKS = 3;

export default function Onboarding() {
  const user = useSession((s) => s.user);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(user?.displayName ?? '');
  const [picked, setPicked] = useState<string[]>(['steps', 'water', 'read']);
  const [notif, setNotif] = useState<boolean | null>(null);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  const toggle = (key: string) => {
    void haptic.select();
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : p.length >= MAX_PICKS ? p : [...p, key]));
  };

  const finish = async () => {
    setSaving(true);
    try {
      if (name.trim() && name.trim() !== user?.displayName) await useSession.getState().updateProfile({ displayName: name.trim() });
      for (const [i, key] of picked.entries()) {
        const { key: _k, blurb: _b, ...draft } = TEMPLATES.find((t) => t.key === key)!;
        await saveHabit({ ...draft, sortOrder: i });
      }
      await useData.getState().load();
      void syncNow();
      await useSession.getState().setOnboarded();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen contentContainerStyle={{ padding: space.xxl, gap: space.xl, paddingBottom: 60 }}>
      <View style={st.progress}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[st.progressDot, i <= step && { backgroundColor: colors.violet }]} />
        ))}
      </View>

      {step === 0 ? (
        <>
          <Text variant="display">What should we call you?</Text>
          <Text variant="body" color={colors.textMuted}>
            Shown on your profile.
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your first name"
            placeholderTextColor={colors.textFaint}
            autoFocus
            maxLength={60}
            style={st.input}
            returnKeyType="next"
            onSubmitEditing={() => setStep(1)}
            accessibilityLabel="Your name"
          />
          <GradientButton label="Continue" onPress={() => setStep(1)} />
        </>
      ) : null}

      {step === 1 ? (
        <>
          <Text variant="display">Start with three.</Text>
          <Text variant="body" color={colors.textMuted}>
            You can add more later.
          </Text>
          <View style={{ gap: space.md }}>
            {STARTERS.map((t) => {
              const meta = categoryMeta[t.category];
              const on = picked.includes(t.key);
              return (
                <Pressable
                  key={t.key}
                  onPress={() => toggle(t.key)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={[st.template, on && { borderColor: alpha(meta.color, 0.6), backgroundColor: alpha(meta.color, 0.08) }]}
                >
                  <IconTile icon={meta.icon} color={meta.color} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text variant="headline">{t.name}</Text>
                    <Text variant="bodySm" color={colors.textMuted}>
                      {t.blurb}
                    </Text>
                  </View>
                  <Icon name={on ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={24} color={on ? meta.color : colors.textFaint} />
                </Pressable>
              );
            })}
          </View>
          <Text variant="bodySm" color={colors.textFaint} style={{ textAlign: 'center' }}>
            {picked.length} of {MAX_PICKS} picked
          </Text>
          <GradientButton label="Continue" onPress={() => setStep(2)} disabled={picked.length === 0} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text variant="display">Stay on track.</Text>
          <Text variant="body" color={colors.textMuted}>
            Optional. Change it in Profile.
          </Text>
          <Card style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <IconTile icon="bell-ring-outline" color={colors.amber} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">Evening nudge</Text>
                <Text variant="bodySm" color={colors.textMuted}>
                  Only if habits are still open.
                </Text>
              </View>
            </View>
            <Button
              label={notif === null ? 'Turn on reminders' : notif ? 'Reminders on' : 'Turn on in phone Settings'}
              icon={notif ? 'check' : undefined}
              tone={notif ? 'accent' : 'neutral'}
              disabled={notif === true}
              onPress={async () => setNotif((await requestNotifications()).ok)}
            />
          </Card>
          <Card style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <IconTile icon="heart-pulse" color={colors.red} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">Connect {health.name}</Text>
                <Text variant="bodySm" color={colors.textMuted}>
                  Fills in your steps.
                </Text>
              </View>
            </View>
            <Button
              label={healthOk === null ? `Connect ${health.name}` : healthOk ? 'Connected' : 'Not available here'}
              icon={healthOk ? 'check' : undefined}
              tone={healthOk ? 'accent' : 'neutral'}
              disabled={healthOk !== null}
              onPress={async () => setHealthOk(await connectHealth())}
            />
          </Card>
          <GradientButton label="Start my first day" icon="lightning-bolt" onPress={finish} loading={saving} />
        </>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6, marginTop: space.md },
  progressDot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.cardHigh },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel + 2,
    paddingHorizontal: space.lg,
    paddingVertical: 16,
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: 18,
  },
  template: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.panel + 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
});
