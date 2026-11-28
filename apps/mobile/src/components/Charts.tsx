import type { DayRate } from '@zenith/core';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { alpha, colors } from '../theme/tokens';
import { formatAmount, shortDate } from '../lib/format';
import { Text } from './ui';

function useWidth(initial = 300) {
  const [w, setW] = useState(initial);
  return [w, (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)] as const;
}

/** Smooth line between points (monotone-ish cubic). */
function smoothPath(pts: [number, number][]) {
  if (pts.length === 0) return '';
  let d = `M ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const cx = (x0 + x1) / 2;
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

/** Completion-rate trend; rest days carry the previous value so the line stays continuous. */
export function TrendChart({ series, color = colors.violet, height = 150 }: { series: DayRate[]; color?: string; height?: number }) {
  const [width, onLayout] = useWidth();
  const pad = 6;
  const values: number[] = [];
  for (const p of series) values.push(p.rate ?? values[values.length - 1] ?? 0);
  const step = series.length > 1 ? (width - pad * 2) / (series.length - 1) : 0;
  const pts = values.map((v, i) => [pad + i * step, pad + (1 - v) * (height - pad * 2)] as [number, number]);
  const line = smoothPath(pts);
  const area = pts.length ? `${line} L ${pts[pts.length - 1]![0]} ${height} L ${pts[0]![0]} ${height} Z` : '';
  const ticks = series.length > 1 ? [0, Math.floor((series.length - 1) / 2), series.length - 1] : [0];

  return (
    <View onLayout={onLayout} accessibilityLabel="Completion trend chart">
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.35} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {[0.25, 0.5, 0.75].map((g) => (
          <Line key={g} x1={0} x2={width} y1={pad + g * (height - pad * 2)} y2={pad + g * (height - pad * 2)} stroke={colors.border} strokeDasharray="3 5" />
        ))}
        <Path d={area} fill="url(#fill)" />
        <Path d={line} stroke={color} strokeWidth={2.5} fill="none" />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        {ticks.map((i) => (
          <Text key={i} variant="bodySm" color={colors.textFaint} style={{ fontSize: 11 }}>
            {series[i] ? shortDate(series[i]!.day) : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Daily bars (e.g. steps) with the best day highlighted. */
export function BarChart({ data, goal, labels, height = 120 }: { data: number[]; goal: number; labels: string[]; height?: number }) {
  const [width, onLayout] = useWidth();
  const max = Math.max(goal, ...data, 1);
  const gap = 10;
  const barW = Math.max(8, (width - gap * (data.length - 1)) / data.length);
  const best = data.indexOf(Math.max(...data));
  return (
    <View onLayout={onLayout}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        {data.map((v, i) => (
          <Text key={i} variant="bodySm" color={i === best && v > 0 ? colors.amber : colors.textFaint} style={{ width: barW, textAlign: 'center', fontSize: 10 }}>
            {v > 0 ? formatAmount(v) : '–'}
          </Text>
        ))}
      </View>
      <Svg width={width} height={height}>
        <Line x1={0} x2={width} y1={height - (goal / max) * height} y2={height - (goal / max) * height} stroke={alpha(colors.lime, 0.5)} strokeDasharray="4 4" />
        {data.map((v, i) => {
          const h = Math.max(6, (v / max) * height);
          const met = v >= goal;
          const fill = i === best && v > 0 ? colors.amber : met ? colors.cyan : alpha(colors.violet, 0.55);
          return <Rect key={i} x={i * (barW + gap)} y={height - h} width={barW} height={h} rx={barW / 2} fill={fill} />;
        })}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        {labels.map((l, i) => (
          <Text key={i} variant="label" color={colors.textFaint} style={{ width: barW, textAlign: 'center', letterSpacing: 0 }}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}
