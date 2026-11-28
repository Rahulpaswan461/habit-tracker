import { achievements } from '@zenith/core';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Icon, ProgressBar, StackHeader, Text } from '../components/ui';
import { useData } from '../hooks/useData';
import { alpha, colors, gutter, radius, space, type IconName } from '../theme/tokens';

const ICONS: Record<string, IconName> = {
  'first-check': 'check-circle-outline',
  'first-perfect': 'star-outline',
  'streak-3': 'fire',
  'streak-7': 'fire',
  'streak-30': 'fire-circle',
  'streak-100': 'crown-outline',
  'shield-1': 'shield-check-outline',
  comeback: 'restore',
  'perfect-50': 'calendar-star',
  'checkins-100': 'numeric',
  'habits-5': 'format-list-checks',
};

/** Milestones earned from your own history. */
export default function Achievements() {
  const { input, streak, ledger } = useData();
  const list = useMemo(() => achievements(input, streak.records, streak.best, ledger.earned), [input, streak.records, streak.best, ledger.earned]);
  const earned = list.filter((a) => a.earned);
  const next = list.filter((a) => !a.earned).sort((a, b) => b.progress - a.progress);

  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: gutter }}>
        <StackHeader title="Achievements" />
      </View>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <Card style={st.summary}>
          <Text variant="stat">
            {earned.length}
            <Text variant="title" color={colors.textMuted}>
              {' '}
              / {list.length}
            </Text>
          </Text>
          <Text variant="bodySm" color={colors.textMuted}>
            achievements earned
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: space.sm }}>
            <ProgressBar value={earned.length / list.length} color={colors.lime} height={6} />
          </View>
        </Card>

        {next.length ? (
          <View style={{ gap: space.sm }}>
            <Text variant="headline" color={colors.textMuted} style={{ fontSize: 15 }} accessibilityRole="header">
              In progress
            </Text>
            {next.map((a) => (
              <Card key={a.id} style={st.row}>
                <View style={[st.badge, st.locked]}>
                  <Icon name={ICONS[a.id] ?? 'star-outline'} size={22} color={colors.textMuted} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="headline">{a.title}</Text>
                  <Text variant="bodySm" color={colors.textMuted}>
                    {a.description}
                  </Text>
                  <View style={st.progressRow}>
                    <ProgressBar value={a.progress} color={colors.violet} />
                    <Text variant="caption" color={colors.textMuted}>
                      {a.progressLabel}
                    </Text>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        {earned.length ? (
          <View style={{ gap: space.sm }}>
            <Text variant="headline" color={colors.textMuted} style={{ fontSize: 15 }} accessibilityRole="header">
              Earned
            </Text>
            {earned.map((a) => (
              <Card key={a.id} style={st.row} accent={colors.lime}>
                <View style={[st.badge, { backgroundColor: alpha(colors.lime, 0.16) }]}>
                  <Icon name={ICONS[a.id] ?? 'star'} size={22} color={colors.lime} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="headline">{a.title}</Text>
                  <Text variant="bodySm" color={colors.textMuted}>
                    {a.description}
                  </Text>
                </View>
                <Icon name="check-decagram" size={22} color={colors.lime} />
              </Card>
            ))}
          </View>
        ) : (
          <Text variant="bodySm" color={colors.textMuted}>
            Finish a habit to earn your first.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingBottom: 60, gap: space.lg },
  summary: { alignItems: 'center', gap: 2, paddingVertical: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: { width: 48, height: 48, borderRadius: radius.panel + 2, alignItems: 'center', justifyContent: 'center' },
  locked: { backgroundColor: colors.cardHigh },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2 },
});
