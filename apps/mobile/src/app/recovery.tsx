import { addDays, goalOf, SHIELD_EARN_EVERY, SHIELD_MAX } from '@zenith/core';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { Button, Card, Group, Icon, IconTile, ListRow, Screen, StackHeader, Text } from '../components/ui';
import { useData } from '../hooks/useData';
import { freezeDay, recoverHabit } from '../lib/actions';
import { formatNumber, longDate, shortDate, untilMidnight } from '../lib/format';
import { alpha, categoryMeta, colors, radius, space } from '../theme/tokens';

export default function Recovery() {
  const { recovery, ledger, habits, entries, today } = useData();
  const [clock, setClock] = useState(untilMidnight());
  useEffect(() => {
    const t = setInterval(() => setClock(untilMidnight()), 30_000);
    return () => clearInterval(t);
  }, []);

  const history = useMemo(() => {
    const since = addDays(today, -30);
    const saved = new Map<string, string[]>();
    for (const e of entries) {
      if (e.source !== 'recovery' || e.day < since) continue;
      const name = habits.find((h) => h.id === e.habitId)?.name ?? 'Habit';
      saved.set(e.day, [...(saved.get(e.day) ?? []), name]);
    }
    return [
      ...[...saved].map(([day, names]) => ({ day, kind: 'saved' as const, detail: `Logged late: ${names.join(', ')}` })),
      ...ledger.used.filter((d) => d >= since).map((day) => ({ day, kind: 'shield' as const, detail: 'Covered by a shield' })),
    ].sort((a, b) => b.day.localeCompare(a.day));
  }, [entries, habits, ledger.used, today]);

  const confirmShield = () => {
    const go = () => freezeDay(recovery.day);
    const message = `Covers ${longDate(recovery.day)}. ${ledger.balance - 1} left after this.`;
    if (Platform.OS === 'web') return go();
    Alert.alert('Use a shield?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Use shield', onPress: go },
    ]);
  };

  return (
    <Screen>
      <StackHeader title="Streak recovery" />

      {recovery.active ? (
        <Card accent={colors.amber} style={{ gap: space.md }}>
          <View style={st.headRow}>
            <IconTile icon="shield-alert-outline" color={colors.amber} />
            <View style={{ flex: 1 }}>
              <Text variant="headline">Yesterday can still be saved</Text>
              <Text variant="bodySm" color={colors.textMuted}>
                {clock} left · keeps your {recovery.streakIfRecovered}-day streak
              </Text>
            </View>
          </View>
          <View style={{ gap: space.sm }}>
            {recovery.missing.map((m) => {
              const h = habits.find((x) => x.id === m.habitId);
              if (!h) return null;
              const meta = categoryMeta[h.category];
              return (
                <View key={m.habitId} style={st.missing}>
                  <IconTile icon={meta.icon} color={meta.color} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" numberOfLines={1}>
                      {h.name}
                    </Text>
                    <Text variant="caption" color={colors.textMuted}>
                      {h.kind === 'check' ? 'Not logged' : `${formatNumber(m.value)} of ${formatNumber(goalOf(h))} ${h.unit ?? ''}`}
                    </Text>
                  </View>
                  <Button label="Log it" small onPress={() => recoverHabit(h, recovery.day)} />
                </View>
              );
            })}
          </View>
          <Button
            label={ledger.balance > 0 ? `Use a shield (${ledger.balance} left)` : 'No shields left'}
            icon="shield-check-outline"
            tone="accent"
            disabled={ledger.balance === 0}
            onPress={confirmShield}
          />
        </Card>
      ) : (
        <Card style={st.headRow}>
          <IconTile icon="shield-check" color={colors.green} />
          <View style={{ flex: 1 }}>
            <Text variant="headline">Nothing to recover</Text>
            <Text variant="bodySm" color={colors.textMuted}>
              A missed day can be saved until the next day ends.
            </Text>
          </View>
        </Card>
      )}

      <Card style={{ gap: space.lg }}>
        <View style={st.headRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline">Streak shields</Text>
            <Text variant="bodySm" color={colors.textMuted}>
              {ledger.balance < SHIELD_MAX ? `Next one after ${ledger.nextShieldIn} more perfect day${ledger.nextShieldIn === 1 ? '' : 's'}` : 'All shields ready'}
            </Text>
          </View>
          <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
            {ledger.balance}
            <Text variant="body" color={colors.textMuted}>
              {' '}
              / {SHIELD_MAX}
            </Text>
          </Text>
        </View>
        <View style={st.shields}>
          {Array.from({ length: SHIELD_MAX }).map((_, i) => {
            const ready = i < ledger.balance;
            return (
              <View key={i} style={[st.shield, ready && st.shieldReady]} accessibilityLabel={ready ? `Shield ${i + 1} ready` : `Shield ${i + 1} not earned yet`}>
                <Icon name={ready ? 'shield' : 'shield-outline'} size={26} color={ready ? colors.cyan : colors.textFaint} />
              </View>
            );
          })}
        </View>
        <View style={{ gap: space.md }}>
          <Rule icon="timer-sand" text="Save a missed day until the next day ends." />
          <Rule icon="star-four-points-outline" text={`1 shield per ${SHIELD_EARN_EVERY} perfect days. Hold up to ${SHIELD_MAX}.`} />
          <Rule icon="calendar-blank-outline" text="Rest days never break a streak." />
        </View>
      </Card>

      <Group title="Last 30 days">
        {history.length === 0 ? (
          <ListRow icon="history" title="All days counted normally" />
        ) : (
          history.map((item) => (
            <ListRow
              key={`${item.kind}-${item.day}`}
              icon={item.kind === 'shield' ? 'shield-outline' : 'history'}
              color={item.kind === 'shield' ? colors.cyan : colors.green}
              title={shortDate(item.day)}
              detail={item.detail}
            />
          ))
        )}
      </Group>
    </Screen>
  );
}

function Rule({ icon, text }: { icon: Parameters<typeof Icon>[0]['name']; text: string }) {
  return (
    <View style={st.rule}>
      <Icon name={icon} size={18} color={colors.textMuted} />
      <Text variant="bodySm" color={colors.textMuted} style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  missing: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.panel, backgroundColor: colors.card },
  shields: { flexDirection: 'row', gap: space.sm },
  shield: { flex: 1, alignItems: 'center', paddingVertical: space.md, borderRadius: radius.panel, backgroundColor: colors.cardHigh },
  shieldReady: { backgroundColor: alpha(colors.cyan, 0.1) },
  rule: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
});
