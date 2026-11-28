import { habitStats, isScheduled, type Habit } from '@zenith/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, Icon, IconTile, ProgressBar, Screen, ScreenHeader, SectionTitle, Text } from '../../components/ui';
import { useData } from '../../hooks/useData';
import { pct, scheduleText, timeOfDayLabel } from '../../lib/format';
import { alpha, categoryMeta, colors, radius, space } from '../../theme/tokens';

export default function Habits() {
  const { habits, input, streak, today } = useData();
  const stats = useMemo(() => new Map(habitStats(input, streak.records, 30).map((s) => [s.habitId, s])), [input, streak.records]);
  const active = habits.filter((h) => !h.archivedDay);
  const archived = habits.filter((h) => h.archivedDay);
  const dueToday = active.filter((h) => isScheduled(h, today)).length;

  return (
    <Screen>
      <ScreenHeader
        title="Habits"
        subtitle={active.length ? `${active.length} active · ${dueToday} due today` : undefined}
        right={
          <Pressable onPress={() => router.push('/library')} style={st.add} accessibilityRole="button" accessibilityLabel="Add a habit" hitSlop={6}>
            <Icon name="plus" size={22} color={colors.white} />
          </Pressable>
        }
      />

      {active.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxxl }}>
          <IconTile icon="sprout" color={colors.lime} size={48} />
          <Text variant="headline">No habits yet</Text>
          <Text variant="bodySm" color={colors.textMuted} style={{ textAlign: 'center', maxWidth: 260 }}>
            Start with one you can do daily.
          </Text>
          <Button label="Browse the library" icon="bookshelf" onPress={() => router.push('/library')} />
        </Card>
      ) : (
        <View style={{ gap: space.sm }}>
          {active.map((h) => (
            <HabitRow key={h.id} habit={h} rate={stats.get(h.id)?.rate ?? null} streakDays={stats.get(h.id)?.streak ?? 0} />
          ))}
        </View>
      )}

      {active.length > 0 ? <Button label="Add a habit" icon="plus" onPress={() => router.push('/library')} /> : null}

      {archived.length > 0 ? (
        <>
          <SectionTitle title={`Archived (${archived.length})`} />
          <View style={{ gap: space.sm }}>
            {archived.map((h) => (
              <HabitRow key={h.id} habit={h} rate={null} streakDays={0} archived />
            ))}
          </View>
          <Text variant="bodySm" color={colors.textFaint}>
            History kept. Not counted toward your days.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

function HabitRow({ habit, rate, streakDays, archived }: { habit: Habit; rate: number | null; streakDays: number; archived?: boolean }) {
  const meta = categoryMeta[habit.category];
  const detail = `${scheduleText(habit.scheduleDays)} · ${timeOfDayLabel(habit.timeOfDay)}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/habits/[id]', params: { id: habit.id } })}
      style={({ pressed }) => [st.row, archived && { opacity: 0.6 }, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${habit.name}. ${detail}.${rate != null ? ` ${pct(rate)} in the last 30 days.` : ''}${streakDays ? ` ${streakDays}-day streak.` : ''} Open details`}
    >
      <IconTile icon={meta.icon} color={meta.color} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="headline" numberOfLines={1}>
          {habit.name}
        </Text>
        <Text variant="bodySm" color={colors.textMuted} numberOfLines={1}>
          {detail}
        </Text>
        {!archived && rate != null ? (
          <View style={st.rateRow}>
            <ProgressBar value={rate} color={meta.color} height={3} />
            <Text variant="caption" color={colors.textMuted} style={{ minWidth: 34, textAlign: 'right' }}>
              {pct(rate)}
            </Text>
          </View>
        ) : null}
      </View>
      {streakDays > 0 ? (
        <View style={st.streak}>
          <Icon name="fire" size={14} color={colors.amber} />
          <Text variant="caption" color={colors.amber}>
            {streakDays}
          </Text>
        </View>
      ) : null}
      <Icon name="chevron-right" color={colors.textFaint} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: alpha(colors.amber, 0.12) },
});
