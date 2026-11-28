import { compareStreaks } from '@zenith/core';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { alpha, colors, space } from '../theme/tokens';
import { Icon, Text } from './ui';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const HEIGHT = 150;
const PAD = { top: 10, bottom: 18, left: 4, right: 4 };

function pathOf(values: number[], x: (i: number) => number, y: (v: number) => number) {
  return values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
}

function lengthOf(values: number[], x: (i: number) => number, y: (v: number) => number) {
  let len = 0;
  for (let i = 1; i < values.length; i++) len += Math.hypot(x(i) - x(i - 1), y(values[i]!) - y(values[i - 1]!));
  return len;
}

/** One line that draws itself from left to right. */
function DrawnLine({ d, length, color, width, delay }: { d: string; length: number; color: string; width: number; delay: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return p.set(1);
    p.set(0);
    p.set(withDelay(delay, withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) })));
  }, [d, delay, p, reduce]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - p.value) }));
  return (
    <AnimatedPath
      d={d}
      stroke={color}
      strokeWidth={width}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeDasharray={`${length} ${length}`}
      animatedProps={animatedProps}
    />
  );
}

/**
 * "Why your streak lasts here": the same 30 days with three off days, counted the usual way
 * (back to zero) and with Zenith's real streak and shield rules.
 */
export function StreakComparison({ compact }: { compact?: boolean }) {
  const data = useMemo(() => compareStreaks(30, [8, 16, 25]), []);
  const [width, setWidth] = useState(300);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const max = Math.max(...data.zenith);
  const x = (i: number) => PAD.left + (i / (data.days - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / max) * (HEIGHT - PAD.top - PAD.bottom);
  const typicalD = pathOf(data.typical, x, y);
  const zenithD = pathOf(data.zenith, x, y);
  const endZenith = data.zenith[data.days - 1]!;
  const endTypical = data.typical[data.days - 1]!;

  return (
    <View style={{ gap: space.md }}>
      {compact ? null : (
        <View style={{ gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            One month, three missed days
          </Text>
        </View>
      )}

      <View
        onLayout={onLayout}
        accessible
        accessibilityLabel={`Chart. Over 30 days with 3 off days, a typical app ends at a ${endTypical}-day streak; Zenith ends at ${endZenith} days.`}
      >
        <Svg width={width} height={HEIGHT}>
          {[0.25, 0.5, 0.75].map((g) => (
            <Line key={g} x1={0} x2={width} y1={PAD.top + g * (HEIGHT - PAD.top - PAD.bottom)} y2={PAD.top + g * (HEIGHT - PAD.top - PAD.bottom)} stroke={colors.border} strokeDasharray="3 6" />
          ))}
          <Line x1={0} x2={width} y1={HEIGHT - PAD.bottom} y2={HEIGHT - PAD.bottom} stroke={colors.border} />
          <DrawnLine d={typicalD} length={lengthOf(data.typical, x, y)} color={alpha(colors.orange, 0.85)} width={2} delay={150} />
          <DrawnLine d={zenithD} length={lengthOf(data.zenith, x, y)} color={colors.lime} width={3} delay={500} />
          {data.missDays.map((d) => (
            <Circle key={d} cx={x(d - 1)} cy={y(data.zenith[d - 1]!)} r={4} fill={colors.cyan} stroke={colors.card} strokeWidth={2} />
          ))}
        </Svg>
        <View style={st.axis}>
          <Text variant="caption" color={colors.textFaint}>
            Day 1
          </Text>
          <Text variant="caption" color={colors.textFaint}>
            Day 30
          </Text>
        </View>
      </View>

      <View style={st.results}>
        <View style={[st.result, { borderColor: alpha(colors.lime, 0.35), backgroundColor: alpha(colors.lime, 0.06) }]}>
          <View style={st.legendRow}>
            <View style={[st.swatch, { backgroundColor: colors.lime }]} />
            <Text variant="caption" color={colors.textMuted}>
              With Zenith
            </Text>
          </View>
          <Text variant="title" color={colors.lime}>
            {endZenith} days
          </Text>
        </View>
        <View style={st.result}>
          <View style={st.legendRow}>
            <View style={[st.swatch, { backgroundColor: colors.orange }]} />
            <Text variant="caption" color={colors.textMuted}>
              Other apps
            </Text>
          </View>
          <Text variant="title" color={colors.textMuted}>
            {endTypical} days
          </Text>
        </View>
      </View>
      <View style={st.legendRow}>
        <Icon name="shield" size={14} color={colors.cyan} />
        <Text variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
          Blue dots are days saved by a shield.
        </Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  results: { flexDirection: 'row', gap: space.sm },
  result: { flex: 1, gap: 2, padding: space.md, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.cardHigh },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 3, borderRadius: 2 },
});
