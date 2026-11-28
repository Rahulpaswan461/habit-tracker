import { addDays, diffDays, goalOf, habitHistory, habitStreak, parseDay, weekdayIndex } from '@zenith/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Group, IconTile, ListRow, StackHeader, Text } from '../../components/ui';
import { archiveHabit } from '../../db/repo';
import { useData, valueOf } from '../../hooks/useData';
import { logValue, refreshReminders, useUi } from '../../lib/actions';
import { formatNumber, pct, scheduleText, shortDate, timeOfDayLabel } from '../../lib/format';
import { alpha, categoryMeta, colors, gutter, space } from '../../theme/tokens';

const WEEKS = 12;

/** One habit: how it's going, its history, and what you can do with it. */
export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const { habits, input, streak, today } = data;
  const habit = habits.find((h) => h.id === id);

  const view = useMemo(() => {
    if (!habit) return null;
    const sinceCreated = Math.max(1, diffDays(habit.createdDay, today) + 1);
    const all = habitHistory(habit, input, Math.min(sinceCreated, 730));
    let best = 0;
    let run = 0;
    for (const d of all) {
      if (!d.scheduled) continue;
      if (d.met) best = Math.max(best, ++run);
      else if (d.day !== today) run = 0;
    }
    const last30 = all.slice(-30).filter((d) => d.scheduled && (d.met || d.day !== today));
    const rate = last30.length ? last30.filter((d) => d.met).length / last30.length : null;
    const totalDone = all.filter((d) => d.met).length;
    // Grid: WEEKS full weeks ending this week, Monday first.
    const start = addDays(today, -weekdayIndex(today) - (WEEKS - 1) * 7);
    const byDay = new Map(habitHistory(habit, input, diffDays(start, today) + 1).map((d) => [d.day, d]));
    const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
    const recent = all.filter((d) => d.scheduled).slice(-7).reverse();
    return { best, rate, totalDone, weeks, byDay, recent, current: habitStreak(habit, input, streak.records) };
  }, [habit, input, streak.records, today]);

  if (!habit || !view) {
    return (
      <SafeAreaView style={st.screen}>
        <View style={{ paddingHorizontal: gutter }}>
          <StackHeader title="Habit" />
          <Text variant="body" color={colors.textMuted}>
            This habit no longer exists.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const meta = categoryMeta[habit.category];
  const goal = goalOf(habit);
  const todayValue = valueOf(data, habit.id, today);
  const archived = !!habit.archivedDay;
  const unit = habit.kind === 'check' ? '' : ` ${habit.unit ?? ''}`;

  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: gutter }}>
        <StackHeader title={meta.label} right={<Button label="Edit" small onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })} />} />
      </View>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <View style={st.hero}>
          <IconTile icon={meta.icon} color={meta.color} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title" accessibilityRole="header">
              {habit.name}
            </Text>
            <Text variant="bodySm" color={colors.textMuted}>
              {habit.kind === 'check' ? 'Yes or no' : `Goal ${formatNumber(goal)}${unit}`} · {scheduleText(habit.scheduleDays)} · {timeOfDayLabel(habit.timeOfDay)}
            </Text>
            {habit.reminderTime ? (
              <Text variant="caption" color={colors.textFaint}>
                Reminder at {habit.reminderTime}
              </Text>
            ) : null}
          </View>
        </View>

        {archived ? (
          <Card accent={colors.amber}>
            <Text variant="bodySm">Archived on {shortDate(habit.archivedDay!)}. It keeps its history but no longer counts toward your days.</Text>
          </Card>
        ) : null}

        <Card style={st.stats}>
          <Stat value={String(view.current)} label="Current streak" />
          <View style={st.divider} />
          <Stat value={String(view.best)} label="Best streak" />
          <View style={st.divider} />
          <Stat value={pct(view.rate)} label="Last 30 days" />
          <View style={st.divider} />
          <Stat value={String(view.totalDone)} label="Times done" />
        </Card>

        {!archived && habit.kind !== 'check' && habit.kind !== 'steps' ? (
          <Card style={{ gap: space.sm }}>
            <Text variant="headline">Today</Text>
            <Text variant="bodySm" color={colors.textMuted}>
              {formatNumber(todayValue)} of {formatNumber(goal)}
              {unit}
            </Text>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Button label={`Remove ${formatNumber(habit.increment ?? 1)}`} small onPress={() => logValue(habit, today, Math.max(0, todayValue - (habit.increment ?? 1)))} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label={`Add ${formatNumber(habit.increment ?? 1)}`} small onPress={() => logValue(habit, today, todayValue + (habit.increment ?? 1))} />
              </View>
            </View>
          </Card>
        ) : null}

        <Card style={{ gap: space.md }}>
          <Text variant="headline">Last {WEEKS} weeks</Text>
          <View style={st.grid} accessible accessibilityLabel={`Done ${view.totalDone} times. ${pct(view.rate)} of scheduled days in the last 30 days.`}>
            {view.weeks.map((week, w) => (
              <View key={w} style={st.gridCol}>
                {week.map((day) => {
                  const d = view.byDay.get(day);
                  const future = day > today;
                  const before = day < habit.createdDay;
                  const bg = future || before || !d ? colors.surface : d.met ? meta.color : d.scheduled ? colors.cardHigh : alpha(colors.cardHigh, 0.4);
                  return <View key={day} style={[st.cell, { backgroundColor: bg }, day === today && st.todayCell]} />;
                })}
              </View>
            ))}
          </View>
          <View style={st.gridKey}>
            <KeySwatch color={meta.color} label="Done" />
            <KeySwatch color={colors.cardHigh} label="Not done" />
            <KeySwatch color={alpha(colors.cardHigh, 0.4)} label="Not scheduled" />
          </View>
        </Card>

        <Group title="Recent days">
          {view.recent.map((d) => (
            <ListRow
              key={d.day}
              icon={d.met ? 'check-circle' : d.day === today ? 'clock-outline' : 'close-circle-outline'}
              color={d.met ? colors.lime : d.day === today ? colors.textMuted : colors.orange}
              title={d.day === today ? 'Today' : parseDay(d.day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              detail={habit.kind === 'check' ? (d.met ? 'Done' : d.day === today ? 'Not yet' : 'Missed') : `${formatNumber(d.value)} of ${formatNumber(goal)}${unit}`}
            />
          ))}
        </Group>

        <Button
          label={archived ? 'Restore habit' : 'Archive habit'}
          icon={archived ? 'archive-arrow-up-outline' : 'archive-outline'}
          onPress={async () => {
            await archiveHabit(habit.id, !archived);
            await refreshReminders();
            useUi.getState().showToast(archived ? `${habit.name} restored` : `${habit.name} archived`);
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </View>
  );
}

function KeySwatch({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[st.swatch, { backgroundColor: color }]} />
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingBottom: 60, gap: space.lg },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingTop: space.sm },
  stats: { flexDirection: 'row', paddingVertical: space.lg, paddingHorizontal: space.sm },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  grid: { flexDirection: 'row', gap: 4, justifyContent: 'space-between' },
  gridCol: { gap: 4, flex: 1 },
  cell: { aspectRatio: 1, borderRadius: 4 },
  todayCell: { borderWidth: 1.5, borderColor: colors.text },
  gridKey: { flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});

