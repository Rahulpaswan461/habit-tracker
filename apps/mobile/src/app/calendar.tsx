import { addMonths, goalOf, isScheduled, monthGrid, monthOf, parseDay, WEEKDAY_SHORT, type Day } from '@zenith/core';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Icon, IconTile, StackHeader, Text } from '../components/ui';
import { useData, valueOf } from '../hooks/useData';
import { formatNumber } from '../lib/format';
import { alpha, categoryMeta, colors, gutter, radius, space } from '../theme/tokens';

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  complete: { bg: colors.lime, fg: colors.bg, label: 'complete' },
  frozen: { bg: alpha(colors.cyan, 0.25), fg: colors.cyan, label: 'saved by a shield' },
  missed: { bg: alpha(colors.orange, 0.18), fg: colors.orange, label: 'missed' },
  partial: { bg: alpha(colors.amber, 0.2), fg: colors.amber, label: 'partly done' },
  pending: { bg: colors.cardHigh, fg: colors.text, label: 'in progress' },
  rest: { bg: 'transparent', fg: colors.textMuted, label: 'rest day' },
};

/** Month-by-month history. Tap a day to see what you did. */
export default function Calendar() {
  const data = useData();
  const { streak, today, habits } = data;
  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState<Day>(today);
  const byDay = useMemo(() => new Map(streak.records.map((r) => [r.day, r])), [streak.records]);
  const firstMonth = streak.records[0] ? monthOf(streak.records[0].day) : monthOf(today);

  const weeks = monthGrid(month);
  const monthDays = weeks.flat().filter((d): d is Day => !!d && d <= today);
  const complete = monthDays.filter((d) => byDay.get(d)?.status === 'complete').length;
  const counted = monthDays.filter((d) => {
    const s = byDay.get(d)?.status;
    return s && s !== 'rest' && s !== 'pending';
  }).length;

  const stateOf = (d: Day) => {
    const r = byDay.get(d);
    if (!r) return null;
    if ((r.status === 'missed' || r.status === 'pending') && r.done > 0) return 'partial';
    return r.status;
  };

  const dayHabits = habits.filter((h) => isScheduled(h, selected));
  const monthLabel = parseDay(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: gutter }}>
        <StackHeader title="Calendar" />
      </View>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <Card style={{ gap: space.md }}>
          <View style={st.monthRow}>
            <Pressable onPress={() => setMonth(addMonths(month, -1))} disabled={month <= firstMonth} hitSlop={8} style={[st.nav, month <= firstMonth && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="Previous month">
              <Icon name="chevron-left" size={24} />
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text variant="headline" accessibilityRole="header">
                {monthLabel}
              </Text>
              <Text variant="caption" color={colors.textMuted}>
                {complete} complete day{complete === 1 ? '' : 's'}
                {counted ? ` of ${counted}` : ''}
              </Text>
            </View>
            <Pressable onPress={() => setMonth(addMonths(month, 1))} disabled={month >= monthOf(today)} hitSlop={8} style={[st.nav, month >= monthOf(today) && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="Next month">
              <Icon name="chevron-right" size={24} />
            </Pressable>
          </View>

          <View style={st.week}>
            {WEEKDAY_SHORT.map((w, i) => (
              <Text key={i} variant="caption" color={colors.textFaint} style={st.weekLabel}>
                {w}
              </Text>
            ))}
          </View>
          {weeks.map((week, wi) => (
            <View key={wi} style={st.week}>
              {week.map((d, di) => {
                if (!d) return <View key={di} style={st.cellWrap} />;
                const state = stateOf(d);
                const style = state ? STATUS_STYLE[state]! : null;
                const future = d > today;
                const isSel = d === selected;
                return (
                  <Pressable
                    key={d}
                    onPress={() => setSelected(d)}
                    disabled={future}
                    style={st.cellWrap}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSel }}
                    accessibilityLabel={`${parseDay(d).toDateString()}${style ? `, ${style.label}` : future ? ', upcoming' : ''}`}
                  >
                    <View style={[st.cell, style && { backgroundColor: style.bg }, isSel && st.selected, d === today && st.today]}>
                      <Text variant="label" color={future ? colors.textFaint : (style?.fg ?? colors.textMuted)}>
                        {parseDay(d).getDate()}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View style={st.key} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {(['complete', 'partial', 'frozen', 'missed'] as const).map((k) => (
              <View key={k} style={st.keyItem}>
                <View style={[st.keyDot, { backgroundColor: k === 'complete' ? colors.lime : STATUS_STYLE[k]!.fg }]} />
                <Text variant="caption" color={colors.textMuted}>
                  {k === 'complete' ? 'Complete' : k === 'partial' ? 'Part done' : k === 'frozen' ? 'Saved' : 'Missed'}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <View style={{ gap: space.sm }}>
          <Text variant="headline" accessibilityRole="header">
            {selected === today ? 'Today' : parseDay(selected).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
          {dayHabits.length === 0 ? (
            <Text variant="bodySm" color={colors.textMuted}>
              Rest day. Nothing scheduled.
            </Text>
          ) : (
            <Card style={{ gap: space.md }}>
              {dayHabits.map((h) => {
                const v = valueOf(data, h.id, selected);
                const done = v >= goalOf(h);
                const meta = categoryMeta[h.category];
                return (
                  <View key={h.id} style={st.habit}>
                    <IconTile icon={meta.icon} color={meta.color} size={32} />
                    <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                      {h.name}
                    </Text>
                    <Text variant="label" color={done ? colors.lime : colors.textMuted}>
                      {h.kind === 'check' ? (done ? 'Done' : 'Not done') : `${formatNumber(v)} / ${formatNumber(goalOf(h))}`}
                    </Text>
                  </View>
                );
              })}
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingBottom: 60, gap: space.lg },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekLabel: { flex: 1, textAlign: 'center' },
  cellWrap: { flex: 1, aspectRatio: 1, padding: 3 },
  cell: { flex: 1, borderRadius: radius.panel - 2, alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 2, borderColor: colors.violet },
  today: { borderWidth: 1, borderColor: colors.text },
  key: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, flexWrap: 'wrap' },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  keyDot: { width: 8, height: 8, borderRadius: 4 },
  habit: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
