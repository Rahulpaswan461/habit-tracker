import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { alpha, colors } from '../theme/tokens';
import { Text } from './ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function Ring({ r, stroke, progress, color, center }: { r: number; stroke: number; progress: number; color: string; center: number }) {
  const circumference = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(Math.min(1, Math.max(0, progress)), { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [progress, p]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - p.value) }));
  return (
    <>
      <Circle cx={center} cy={center} r={r} stroke={alpha(color, 0.15)} strokeWidth={stroke} fill="none" />
      <AnimatedCircle
        cx={center}
        cy={center}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${circumference} ${circumference}`}
        animatedProps={animatedProps}
        transform={`rotate(-90 ${center} ${center})`}
      />
    </>
  );
}

export interface RingSpec {
  progress: number;
  color: string;
}

/** Concentric activity rings with a centred value. */
export function ActivityRings({ rings, size = 150, value, caption }: { rings: RingSpec[]; size?: number; value: string; caption: string }) {
  const stroke = 12;
  const gap = 4;
  const center = size / 2;
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${value} ${caption}`}>
      <Svg width={size} height={size}>
        {rings.map((ring, i) => (
          <Ring key={i} r={center - stroke / 2 - i * (stroke + gap)} stroke={stroke} progress={ring.progress} color={ring.color} center={center} />
        ))}
      </Svg>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="title" style={{ fontSize: 24 }}>
          {value}
        </Text>
        <Text variant="label" color={colors.textMuted} style={{ fontSize: 9 }}>
          {caption}
        </Text>
      </View>
    </View>
  );
}
