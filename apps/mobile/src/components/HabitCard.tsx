import { goalOf, type Habit } from '@zenith/core';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { STEP_QUICK_ADD } from '../lib/actions';
import { formatAmount, formatNumber } from '../lib/format';
import { alpha, categoryMeta, colors, radius, space } from '../theme/tokens';
import { Icon, IconTile, ProgressBar, Text } from './ui';

interface Props {
  habit: Habit;
  value: number;
  streak: number;
  healthLinked: boolean;
  onLog: () => void;
  onOpen: () => void;
}

const SIZE = 44;
const STROKE = 3;

/** Round action: an empty circle for yes/no habits, a progress ring with "+" for amounts. */
function ActionButton({ habit, value, done, onPress, disabled, label }: { habit: Habit; value: number; done: boolean; onPress: () => void; disabled: boolean; label: string }) {
  const meta = categoryMeta[habit.category];
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const press = () => {
    scale.set(withSequence(withTiming(0.88, { duration: 70 }), withSpring(1, { damping: 10 })));
    onPress();
  };
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const progress = Math.min(1, value / goalOf(habit));
  const ringColor = done ? colors.lime : meta.color;

  return (
    <Pressable onPress={press} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[st.action, anim]}>
        {habit.kind === 'check' ? (
          <View style={[st.check, done && { backgroundColor: colors.lime, borderColor: colors.lime }]}>
            {done ? <Icon name="check-bold" size={22} color={colors.bg} /> : null}
          </View>
        ) : (
          <>
            <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
              <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={alpha(ringColor, 0.18)} strokeWidth={STROKE} fill={done ? colors.lime : 'none'} />
              {!done ? (
                <Circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={r}
                  stroke={ringColor}
                  strokeWidth={STROKE}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${c} ${c}`}
                  strokeDashoffset={c * (1 - progress)}
                  transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                />
              ) : null}
            </Svg>
            <Icon name={done ? 'check-bold' : disabled ? 'walk' : 'plus'} size={20} color={done ? colors.bg : ringColor} />
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

export function HabitCard({ habit, value, streak, healthLinked, onLog, onOpen }: Props) {
  const meta = categoryMeta[habit.category];
  const goal = goalOf(habit);
  const done = value >= goal;
  const autoSteps = habit.kind === 'steps' && healthLinked;
  const quick = habit.kind === 'steps' ? (habit.increment ?? STEP_QUICK_ADD) : habit.increment;

  const detail =
    habit.kind === 'check'
      ? done
        ? 'Done today'
        : 'Not done yet'
      : `${formatNumber(value)} of ${formatNumber(goal)} ${habit.unit ?? ''}`.trim();
  const actionLabel =
    habit.kind === 'check'
      ? done
        ? `Mark ${habit.name} as not done`
        : `Mark ${habit.name} as done`
      : autoSteps
        ? `${habit.name}, filled in from Health`
        : `Add ${formatAmount(quick ?? goal)} ${habit.unit ?? ''} to ${habit.name}`;

  return (
    <View style={[st.row, done && st.rowDone]}>
      <Pressable
        onPress={onOpen}
        style={({ pressed }) => [st.main, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel={`${habit.name}. ${detail}. Open details`}
      >
        <IconTile icon={meta.icon} color={meta.color} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="headline" numberOfLines={1} color={done ? colors.textMuted : colors.text}>
            {habit.name}
          </Text>
          <View style={st.metaRow}>
            <Text variant="bodySm" color={done ? colors.lime : colors.textMuted}>
              {detail}
            </Text>
            {streak > 0 ? (
              <View style={st.streak}>
                <Icon name="fire" size={13} color={colors.amber} />
                <Text variant="caption" color={colors.textMuted}>
                  {streak}
                </Text>
              </View>
            ) : null}
            {habit.kind === 'steps' && !healthLinked ? (
              <Text variant="caption" color={colors.textFaint}>
                +{formatAmount(quick ?? STEP_QUICK_ADD)} per tap
              </Text>
            ) : null}
          </View>
          {habit.kind !== 'check' && !done ? <ProgressBar value={value / goal} color={meta.color} height={3} /> : null}
        </View>
      </Pressable>
      <ActionButton habit={habit} value={value} done={done} onPress={onLog} disabled={autoSteps} label={actionLabel} />
    </View>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingVertical: space.md,
    paddingLeft: space.md,
    paddingRight: space.lg,
  },
  rowDone: { backgroundColor: alpha(colors.lime, 0.04), borderColor: alpha(colors.lime, 0.2) },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  action: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  check: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, borderColor: colors.textFaint, alignItems: 'center', justifyContent: 'center' },
});
