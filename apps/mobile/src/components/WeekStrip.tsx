import { addDays, parseDay, startOfWeek, WEEKDAY_SHORT, type Day, type DayRecord } from '@zenith/core';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../theme/tokens';
import { Text } from './ui';

const DOT: Record<string, string | undefined> = {
  complete: colors.lime,
  frozen: colors.cyan,
  missed: colors.orange,
  partial: colors.amber,
};
const LABEL: Record<string, string> = {
  complete: 'complete',
  frozen: 'saved by a shield',
  missed: 'missed',
  partial: 'partly done',
  pending: 'in progress',
  rest: 'rest day',
  future: 'upcoming',
};

export function WeekStrip({ today, records }: { today: Day; records: DayRecord[] }) {
  const byDay = new Map(records.map((r) => [r.day, r]));
  const monday = startOfWeek(today);
  return (
    <View style={st.wrap}>
      {WEEKDAY_SHORT.map((w, i) => {
        const day = addDays(monday, i);
        const rec = byDay.get(day);
        const isToday = day === today;
        let state = day > today ? 'future' : (rec?.status ?? 'rest');
        if ((state === 'missed' || state === 'pending') && rec && rec.done > 0) state = 'partial';
        const dot = DOT[state];
        const content = (
          <>
            <Text variant="caption" color={isToday ? colors.white : colors.textFaint}>
              {w}
            </Text>
            <Text variant="headline" color={isToday ? colors.white : day > today ? colors.textFaint : colors.text}>
              {parseDay(day).getDate()}
            </Text>
            <View style={[st.dot, { backgroundColor: isToday ? colors.white : (dot ?? 'transparent') }]} />
          </>
        );
        return (
          <View key={day} style={{ flex: 1 }} accessible accessibilityLabel={`${parseDay(day).toDateString()}, ${LABEL[state]}`}>
            <View style={[st.cell, isToday && st.today]}>{content}</View>
          </View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 4 },
  cell: { alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: radius.panel },
  today: { backgroundColor: colors.violet },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
