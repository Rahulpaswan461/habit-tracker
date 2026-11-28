import {
  achievements,
  addDays,
  completionSeries,
  habitStats,
  insights,
  periodSummary,
  RANGES,
  WEEKDAY_SHORT,
  weekdayIndex,
  type RangeKey,
} from '@zenith/core';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarChart, TrendChart } from '../../components/Charts';
import { Card, Group, Icon, IconTile, ListRow, ProgressBar, Screen, ScreenHeader, SectionTitle, Text } from '../../components/ui';
import { router } from 'expo-router';
import { useData, valueOf } from '../../hooks/useData';
import { formatNumber, pct } from '../../lib/format';
import { prefsOf, useSession } from '../../lib/session';
import { categoryMeta, colors, fonts, radius, space } from '../../theme/tokens';

const RANGE_LABEL: Record<RangeKey, string> = { week: 'Week', month: 'Month', quarter: '3 months', year: 'Year' };

export default function Progress() {
  const data = useData();
  const prefs = prefsOf(useSession((s) => s.user));
  const [range, setRange] = useState<RangeKey>('month');
  const { input, streak, today, habits, health, ledger, recovery } = data;
  const earnedCount = useMemo(() => achievements(input, streak.records, streak.best, ledger.earned).filter((a) => a.earned).length, [input, streak.records, streak.best, ledger.earned]);

  const summary = useMemo(() => periodSummary(streak.records, today, range), [streak.records, today, range]);
  const series = useMemo(() => completionSeries(streak.records, today, RANGES[range]), [streak.records, today, range]);
  const stats = useMemo(() => habitStats(input, streak.records, 30), [input, streak.records]);
  const tips = useMemo(() => insights(input, streak.records), [input, streak.records]);

  const stepHabit = habits.find((h) => h.kind === 'steps');
  // A steps habit's own target wins over the profile default.
  const stepGoal = stepHabit && !stepHabit.archivedDay ? stepHabit.target : prefs.stepGoal;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const steps = last7.map((d) => health.find((h) => h.day === d)?.steps ?? (stepHabit ? valueOf(data, stepHabit.id, d) : 0));
  const avgSteps = Math.round(steps.reduce((a, b) => a + b, 0) / 7);
  const hasSteps = steps.some((v) => v > 0);
  const rated = stats.filter((x) => x.scheduled > 0);
  const firstDays = summary.rate == null && rated.length === 0;

  return (
    <Screen>
      <ScreenHeader title="Progress" />

      <View style={st.segment} accessibilityRole="tablist">
        {(Object.keys(RANGES) as RangeKey[]).map((r) => (
          <Pressable key={r} onPress={() => setRange(r)} style={[st.segItem, range === r && st.segActive]} accessibilityRole="tab" accessibilityState={{ selected: range === r }}>
            <Text variant="label" color={range === r ? colors.text : colors.textMuted}>
              {RANGE_LABEL[r]}
            </Text>
          </Pressable>
        ))}
      </View>

      {firstDays ? (
        <Card style={st.tip}>
          <Icon name="sprout" size={20} color={colors.lime} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" style={{ fontSize: 15 }}>
              Your progress starts here
            </Text>
            <Text variant="bodySm" color={colors.textMuted}>
              Numbers appear after your first full day.
            </Text>
          </View>
        </Card>
      ) : null}

      <Card style={st.stats}>
        <Stat value={pct(summary.rate)} label="Completed" sub={summary.delta != null ? `${summary.delta >= 0 ? '+' : ''}${summary.delta} pts` : undefined} subColor={summary.delta != null && summary.delta < 0 ? colors.orange : colors.green} />
        <View style={st.divider} />
        <Stat value={String(summary.completeDays)} label="Perfect days" />
        <View style={st.divider} />
        <Stat value={String(streak.best)} label="Best streak" />
      </Card>

      <Group>
        <ListRow icon="calendar-month-outline" color={colors.violet} title="Calendar" detail="Month view" onPress={() => router.push('/calendar')} />
        <ListRow icon="trophy-outline" color={colors.lime} title="Achievements" detail={`${earnedCount} earned`} onPress={() => router.push('/achievements')} />
        <ListRow
          icon={recovery.active ? 'shield-alert-outline' : 'shield-check-outline'}
          color={recovery.active ? colors.amber : colors.cyan}
          title="Streak shields"
          detail={recovery.active ? 'Yesterday can still be saved' : `${ledger.balance} of ${ledger.max} ready`}
          onPress={() => router.push('/recovery')}
        />
      </Group>

      <Card style={{ gap: space.md }}>
        <View style={{ gap: 2 }}>
          <Text variant="headline">Daily completion</Text>
          <Text variant="bodySm" color={colors.textMuted}>
            Last {RANGES[range]} days
          </Text>
        </View>
        {summary.rate == null ? <Text variant="bodySm" color={colors.textFaint}>Log a few days to see a trend.</Text> : <TrendChart series={series} />}
      </Card>

      <Card style={{ gap: space.md }}>
        <View style={st.cardHead}>
          <View style={{ gap: 2, flex: 1 }}>
            <Text variant="headline">Steps</Text>
            <Text variant="bodySm" color={colors.textMuted}>
              Last 7 days · goal {formatNumber(stepGoal)}
            </Text>
          </View>
          {hasSteps ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text variant="headline" style={{ fontVariant: ['tabular-nums'] }}>
                {formatNumber(avgSteps)}
              </Text>
              <Text variant="caption" color={colors.textMuted}>
                daily average
              </Text>
            </View>
          ) : null}
        </View>
        {hasSteps ? (
          <BarChart data={steps} goal={stepGoal} labels={last7.map((d) => WEEKDAY_SHORT[weekdayIndex(d)]!)} />
        ) : (
          <Text variant="bodySm" color={colors.textFaint}>
            Connect Health in Profile to see steps.
          </Text>
        )}
      </Card>

      {rated.length === 0 ? null : (
        <Card style={{ gap: space.lg }}>
          <Text variant="headline">Habits, last 30 days</Text>
          {rated.map((s) => {
            const h = habits.find((x) => x.id === s.habitId)!;
            const meta = categoryMeta[h.category];
            return (
              <View key={s.habitId} style={{ gap: space.sm }}>
                <View style={st.habitRow}>
                  <IconTile icon={meta.icon} color={meta.color} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" style={{ fontFamily: fonts.medium }} numberOfLines={1}>
                      {h.name}
                    </Text>
                    <Text variant="caption" color={colors.textMuted}>
                      {s.met} of {s.scheduled} days{s.streak > 0 ? ` · ${s.streak}-day streak` : ''}
                    </Text>
                  </View>
                  <Text variant="headline" style={{ fontVariant: ['tabular-nums'] }}>
                    {pct(s.rate)}
                  </Text>
                </View>
                <ProgressBar value={s.rate ?? 0} color={meta.color} />
              </View>
            );
          })}
        </Card>
      )}

      {tips.length ? <SectionTitle title="Insights" /> : null}
      {tips.map((t) => (
        <Card key={t.id} style={st.tip}>
          <Icon name={t.tone === 'warning' ? 'alert-circle-outline' : t.tone === 'positive' ? 'check-decagram-outline' : 'lightbulb-on-outline'} size={20} color={t.tone === 'warning' ? colors.orange : t.tone === 'positive' ? colors.lime : colors.cyan} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" style={{ fontSize: 15 }}>
              {t.title}
            </Text>
            <Text variant="bodySm" color={colors.textMuted}>
              {t.body}
            </Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function Stat({ value, label, sub, subColor }: { value: string; label: string; sub?: string; subColor?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text variant="stat" style={{ fontSize: 26, lineHeight: 32 }}>
        {value}
      </Text>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
      {sub ? (
        <Text variant="caption" color={subColor}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.panel, padding: 3, gap: 3 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.panel - 3 },
  segActive: { backgroundColor: colors.cardHigh },
  stats: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space.lg },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  habitRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tip: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
});
