import { goalOf, habitStreak, insights, isScheduled, TIMES_OF_DAY } from '@zenith/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { HabitCard } from '../../components/HabitCard';
import { HowItWorks } from '../../components/HowItWorks';
import { StreakComparison } from '../../components/StreakComparison';
import { ActivityRings } from '../../components/Rings';
import { Avatar, Button, Card, Icon, IconTile, ProgressBar, Screen, ScreenHeader, SectionTitle, Text } from '../../components/ui';
import { LinearGradient } from 'expo-linear-gradient';
import { WeekStrip } from '../../components/WeekStrip';
import { useData, valueOf } from '../../hooks/useData';
import { getMeta, setMeta } from '../../db/repo';
import { quickLog } from '../../lib/actions';
import { formatNumber, longDate, timeOfDayLabel, untilMidnight } from '../../lib/format';
import { prefsOf, useSession } from '../../lib/session';
import { alpha, colors, fonts, radius, space } from '../../theme/tokens';

function greeting(hour = new Date().getHours()) {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Today() {
  const data = useData();
  const user = useSession((s) => s.user);
  const prefs = prefsOf(user);
  const { today, habits, streak, recovery, health, input } = data;
  const firstName = user?.displayName?.split(' ')[0];
  const [introDismissed, setIntroDismissed] = useState(true);
  // Re-read on focus so "How Zenith works" in Profile can bring the walkthrough back.
  useFocusEffect(
    useCallback(() => {
      void getMeta('introDismissed').then((v) => setIntroDismissed(v === '1'));
    }, []),
  );

  const todays = useMemo(() => habits.filter((h) => isScheduled(h, today)).sort((a, b) => a.sortOrder - b.sortOrder), [habits, today]);
  const groups = TIMES_OF_DAY.map((t) => ({ time: t, items: todays.filter((h) => h.timeOfDay === t) })).filter((g) => g.items.length > 0);
  const done = todays.filter((h) => valueOf(data, h.id, today) >= goalOf(h)).length;

  const todayHealth = health.find((h) => h.day === today);
  const stepHabit = habits.find((h) => h.kind === 'steps');
  // A steps habit's own target wins over the profile default.
  const stepGoal = stepHabit && !stepHabit.archivedDay ? stepHabit.target : prefs.stepGoal;
  const steps = todayHealth?.steps ?? (stepHabit ? valueOf(data, stepHabit.id, today) : 0);
  const activeMinutes = todayHealth?.activeMinutes ?? 0;
  const healthLinked = !!todayHealth;
  const tip = useMemo(() => insights(input, streak.records)[0], [input, streak.records]);
  const streakDays = streak.atRisk ? streak.streakIfRecovered : streak.current;

  const summaryLine =
    todays.length === 0
      ? 'Nothing scheduled today'
      : done === todays.length
        ? 'Day complete'
        : `${todays.length - done} habit${todays.length - done === 1 ? '' : 's'} left today`;

  return (
    <Screen>
      <ScreenHeader
        subtitle={longDate(today)}
        title={firstName ? `${greeting()}, ${firstName}` : greeting()}
        right={
          <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Open profile">
            <Avatar name={user?.displayName ?? user?.email} size={40} />
          </Pressable>
        }
      />

      <View style={st.hero}>
        <LinearGradient
          colors={[alpha(colors.violet, 0.28), alpha(colors.violet, 0.04)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={st.heroTop}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="label" color={colors.textMuted}>
              Today
            </Text>
            <Text variant="title">{summaryLine}</Text>
          </View>
          <View style={[st.streakBadge, streakDays > 0 && { backgroundColor: alpha(colors.amber, 0.16), borderColor: alpha(colors.amber, 0.4) }]} accessibilityLabel={`${streakDays} day streak`}>
            <Icon name="fire" size={18} color={streakDays > 0 ? colors.amber : colors.textFaint} />
            <Text variant="headline" color={streakDays > 0 ? colors.amber : colors.textMuted} style={{ fontVariant: ['tabular-nums'] }}>
              {streakDays}
            </Text>
            <Text variant="caption" color={streakDays > 0 ? colors.amber : colors.textMuted}>
              {streakDays === 1 ? 'day' : 'days'}
            </Text>
          </View>
        </View>
        <View style={st.summary}>
          <ActivityRings
            size={112}
            value={`${done}/${todays.length}`}
            caption="habits"
            rings={[
              { progress: todays.length ? done / todays.length : 0, color: done > 0 && done === todays.length ? colors.lime : colors.violet },
              { progress: steps / stepGoal, color: colors.orange },
              { progress: activeMinutes / prefs.activeMinutesGoal, color: colors.cyan },
            ]}
          />
          <View style={{ flex: 1, gap: space.sm }}>
            <Legend color={done > 0 && done === todays.length ? colors.lime : colors.violet} label="Habits" value={`${done} of ${todays.length} done`} />
            <Legend color={colors.orange} label="Steps" value={`${formatNumber(steps)} / ${formatNumber(stepGoal)}`} />
            <Legend color={colors.cyan} label="Active" value={healthLinked ? `${activeMinutes} / ${prefs.activeMinutesGoal} min` : 'Needs Health'} />
          </View>
        </View>
        <ProgressBar value={todays.length ? done / todays.length : 0} color={done > 0 && done === todays.length ? colors.lime : colors.violet} height={6} />
      </View>

      <View style={{ gap: space.sm }}>
        <WeekStrip today={today} records={streak.records} />
        <View style={st.key} accessible accessibilityLabel="Key: lime means done, blue means saved by a shield, yellow means partly done, orange means missed">
          <KeyDot color={colors.lime} label="Done" />
          <KeyDot color={colors.cyan} label="Saved" />
          <KeyDot color={colors.amber} label="Part done" />
          <KeyDot color={colors.orange} label="Missed" />
        </View>
      </View>

      {!introDismissed ? (
        <>
          <HowItWorks
            onClose={() => {
              setIntroDismissed(true);
              void setMeta('introDismissed', '1');
            }}
          />
          <Card>
            <StreakComparison />
          </Card>
        </>
      ) : null}

      {recovery.active ? (
        <Pressable onPress={() => router.push('/recovery')} accessibilityRole="button" accessibilityLabel="Save yesterday's streak">
          <Card accent={colors.amber} style={st.banner}>
            <IconTile icon="shield-alert-outline" color={colors.amber} size={36} />
            <View style={{ flex: 1 }}>
              <Text variant="headline" style={{ fontSize: 15 }}>
                Save your {recovery.streakIfRecovered}-day streak
              </Text>
              <Text variant="bodySm" color={colors.textMuted}>
                {untilMidnight()} left
              </Text>
            </View>
            <Icon name="chevron-right" color={colors.textMuted} />
          </Card>
        </Pressable>
      ) : null}

      {todays.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxxl }}>
          <IconTile icon={habits.length ? 'weather-sunset' : 'sprout'} color={habits.length ? colors.amber : colors.lime} size={48} />
          <Text variant="headline">{habits.length ? 'Rest day' : 'Add your first habit'}</Text>
          <Text variant="bodySm" color={colors.textMuted} style={{ textAlign: 'center', maxWidth: 260 }}>
            {habits.length ? 'Rest days never break a streak.' : 'Start with one small habit.'}
          </Text>
          {habits.length ? null : <Button label="New habit" icon="plus" small onPress={() => router.push('/library')} />}
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.time} style={{ gap: space.sm }}>
            <SectionTitle title={timeOfDayLabel(g.time)} />
            {g.items.map((h) => (
              <HabitCard
                key={h.id}
                habit={h}
                value={valueOf(data, h.id, today)}
                streak={habitStreak(h, input, streak.records)}
                healthLinked={healthLinked}
                onLog={() => quickLog(h, today, valueOf(data, h.id, today))}
                onOpen={() => router.push({ pathname: '/habits/[id]', params: { id: h.id } })}
              />
            ))}
          </View>
        ))
      )}

      {tip ? (
        <Card style={st.tip}>
          <Icon name="lightbulb-on-outline" size={20} color={tip.tone === 'warning' ? colors.orange : colors.cyan} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" style={{ fontSize: 15 }}>
              {tip.title}
            </Text>
            <Text variant="bodySm" color={colors.textMuted}>
              {tip.body}
            </Text>
          </View>
        </Card>
      ) : null}

      {todays.length > 0 ? <Button label="New habit" icon="plus" onPress={() => router.push('/library')} /> : null}
    </Screen>
  );
}

function KeyDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={st.keyItem} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[st.keyDot, { backgroundColor: color }]} />
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={st.legend}>
      <View style={[st.dot, { backgroundColor: color }]} />
      <Text variant="bodySm" color={colors.textMuted} style={{ width: 52 }}>
        {label}
      </Text>
      <Text variant="bodySm" style={{ fontFamily: fonts.medium, fontVariant: ['tabular-nums'], flexShrink: 1 }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { borderRadius: radius.card + 4, padding: space.lg, gap: space.lg, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: alpha(colors.violet, 0.35) },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  streakBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.cardHigh },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: alpha(colors.amber, 0.08) },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tip: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  key: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, flexWrap: 'wrap' },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  keyDot: { width: 7, height: 7, borderRadius: 4 },
});
