import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { alpha, colors, radius, space, type IconName } from '../theme/tokens';
import { Icon, Text } from './ui';

// Colours used inside animation code must be plain values (worklets cannot call alpha()).
const SAVED_BG = alpha(colors.cyan, 0.3);

const SCENE_MS = 3600;
const PAUSE_MS = 1400;

const SCENES: { key: string; tab: string; title: string; caption: string }[] = [
  { key: 'log', tab: 'Log', title: 'Tap to log', caption: 'Amounts add up with each tap.' },
  { key: 'finish', tab: 'Finish', title: 'Finish the day', caption: 'Every habit done adds a day to your streak.' },
  { key: 'recover', tab: 'Recover', title: 'Missed a day?', caption: 'Log it late or use a shield.' },
];

/** Fade/scale in between two points of the timeline. */
function useReveal(t: SharedValue<number>, from: number, to: number) {
  return useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [from, to], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(t.value, [from, to], [0.6, 1], 'clamp') }],
  }));
}

function Check({ t, at, size = 32, color = colors.lime }: { t: SharedValue<number>; at: number; size?: number; color?: string }) {
  const fill = useReveal(t, at, at + 0.06);
  return (
    <View style={[st.checkOuter, { width: size, height: size, borderRadius: size / 2 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, st.checkFill, { borderRadius: size / 2, backgroundColor: color }, fill]}>
        <Icon name="check-bold" size={size * 0.55} color={colors.bg} />
      </Animated.View>
    </View>
  );
}

function MiniHabit({ icon, color, name, children }: { icon: IconName; color: string; name: string; children: React.ReactNode }) {
  return (
    <View style={st.mini}>
      <View style={[st.miniIcon, { backgroundColor: alpha(color, 0.16) }]}>
        <Icon name={icon} size={16} color={color} />
      </View>
      <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>
        {name}
      </Text>
      {children}
    </View>
  );
}

/** Scene 1: a finger taps the circle, it fills, the label changes. */
function LogScene({ t }: { t: SharedValue<number> }) {
  const finger = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.55, 0.7], [0, 1, 1, 0], 'clamp'),
    transform: [
      { translateX: interpolate(t.value, [0, 0.35], [-70, 0], 'clamp') },
      { translateY: interpolate(t.value, [0, 0.35, 0.42, 0.5], [40, 8, 14, 8], 'clamp') },
    ],
  }));
  const before = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0.44, 0.5], [1, 0], 'clamp') }));
  const after = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0.44, 0.5], [0, 1], 'clamp') }));
  return (
    <View style={st.stage}>
      <View style={st.mini}>
        <View style={[st.miniIcon, { backgroundColor: alpha(colors.green, 0.16) }]}>
          <Icon name="meditation" size={16} color={colors.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="label">Meditate</Text>
          <View>
            <Animated.View style={before}>
              <Text variant="caption" color={colors.textMuted}>
                Not done yet
              </Text>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, after]}>
              <Text variant="caption" color={colors.lime}>
                Done today
              </Text>
            </Animated.View>
          </View>
        </View>
        <View>
          <Check t={t} at={0.44} size={36} />
          <Animated.View style={[st.finger, finger]} pointerEvents="none">
            <Icon name="hand-pointing-up" size={30} color={colors.text} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Scene 2: three habits tick one after another, the ring fills, the day completes. */
function FinishScene({ t }: { t: SharedValue<number> }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: c * (1 - interpolate(t.value, [0.12, 0.62], [0, 1], 'clamp')),
  }));
  const badge = useReveal(t, 0.68, 0.78);
  return (
    <View style={[st.stage, { flexDirection: 'row', alignItems: 'center', gap: space.md }]}>
      <View style={{ flex: 1, gap: 6 }}>
        <MiniHabit icon="water" color={colors.cyan} name="Water">
          <Check t={t} at={0.15} size={24} />
        </MiniHabit>
        <MiniHabit icon="run" color={colors.orange} name="Workout">
          <Check t={t} at={0.35} size={24} />
        </MiniHabit>
        <MiniHabit icon="brain" color={colors.violet} name="Read">
          <Check t={t} at={0.55} size={24} />
        </MiniHabit>
      </View>
      <View style={{ alignItems: 'center', gap: 6, width: 96 }}>
        <Svg width={64} height={64}>
          <Circle cx={32} cy={32} r={r} stroke={alpha(colors.lime, 0.15)} strokeWidth={6} fill="none" />
          <AnimatedCircle
            cx={32}
            cy={32}
            r={r}
            stroke={colors.lime}
            strokeWidth={6}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            animatedProps={ring}
            transform="rotate(-90 32 32)"
          />
        </Svg>
        <Animated.View style={[st.pill, badge]}>
          <Icon name="fire" size={12} color={colors.amber} />
          <Text variant="caption" color={colors.amber}>
            Streak +1
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

function RecoverDot({ t, index, label }: { t: SharedValue<number>; index: number; label: string }) {
  const missed = index === 5;
  const style = useAnimatedStyle(() => {
    if (!missed) return { backgroundColor: colors.lime };
    return {
      backgroundColor: interpolateColor(t.value, [0, 0.18, 0.55, 0.62], [colors.cardHigh, colors.orange, colors.orange, SAVED_BG]),
      borderColor: interpolateColor(t.value, [0.55, 0.62], ['transparent', colors.cyan]),
    };
  });
  const missMark = useAnimatedStyle(() => ({ opacity: missed ? interpolate(t.value, [0.18, 0.25, 0.55, 0.6], [0, 1, 1, 0], 'clamp') : 0 }));
  const shieldMark = useAnimatedStyle(() => ({ opacity: missed ? interpolate(t.value, [0.58, 0.64], [0, 1], 'clamp') : 0 }));
  return (
    <View style={{ alignItems: 'center', gap: 4, flex: 1 }}>
      <Text variant="caption" color={colors.textFaint}>
        {label}
      </Text>
      <Animated.View style={[st.dot, missed && { borderWidth: 1.5 }, style]}>
        {!missed ? <Icon name="check-bold" size={13} color={colors.bg} /> : null}
        {missed ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, st.center, missMark]}>
              <Icon name="close" size={14} color={colors.bg} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, st.center, shieldMark]}>
              <Icon name="shield" size={14} color={colors.cyan} />
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Scene 3: a missed day turns orange, a shield drops onto it, the streak survives. */
function RecoverScene({ t }: { t: SharedValue<number> }) {
  const drop = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.3, 0.36, 0.56, 0.6], [0, 1, 1, 0], 'clamp'),
    transform: [{ translateY: interpolate(t.value, [0.3, 0.56], [-34, 6], 'clamp') }],
  }));
  const label = useReveal(t, 0.68, 0.78);
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View style={[st.stage, { gap: space.md }]}>
      <View style={{ flexDirection: 'row' }}>
        {days.map((d, i) => (
          <RecoverDot key={i} t={t} index={i} label={d} />
        ))}
        <Animated.View style={[st.shieldDrop, drop]} pointerEvents="none">
          <Icon name="shield" size={22} color={colors.cyan} />
        </Animated.View>
      </View>
      <Animated.View style={[st.pill, { alignSelf: 'center', backgroundColor: alpha(colors.cyan, 0.12) }, label]}>
        <Icon name="shield-check" size={13} color={colors.cyan} />
        <Text variant="caption" color={colors.cyan}>
          Saturday saved. Streak kept.
        </Text>
      </Animated.View>
    </View>
  );
}

/** Animated, tappable walkthrough of the three things to know. */
export function HowItWorks({ onClose }: { onClose?: () => void }) {
  const reduce = useReducedMotion();
  const [scene, setScene] = useState(0);
  const t = useSharedValue(reduce ? 1 : 0);
  const bar = useSharedValue(0);

  useEffect(() => {
    if (reduce) {
      t.set(1);
      return;
    }
    t.set(0);
    bar.set(0);
    t.set(withTiming(1, { duration: SCENE_MS, easing: Easing.inOut(Easing.quad) }));
    bar.set(withTiming(1, { duration: SCENE_MS + PAUSE_MS, easing: Easing.linear }));
    const timer = setTimeout(() => setScene((s) => (s + 1) % SCENES.length), SCENE_MS + PAUSE_MS);
    return () => clearTimeout(timer);
  }, [scene, reduce, t, bar]);

  const barStyle = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  const current = SCENES[scene]!;

  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text variant="headline" style={{ flex: 1 }} accessibilityRole="header">
          How Zenith works
        </Text>
        {onClose ? (
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide how Zenith works" style={st.close}>
            <Icon name="close" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={st.tabs} accessibilityRole="tablist">
        {SCENES.map((s, i) => (
          <Pressable
            key={s.key}
            onPress={() => setScene(i)}
            style={[st.tab, i === scene && st.tabOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === scene }}
            accessibilityLabel={`Step ${i + 1}: ${s.title}`}
          >
            <Text variant="label" color={i === scene ? colors.text : colors.textMuted}>
              {i + 1}. {s.tab}
            </Text>
            {i === scene && !reduce ? <Animated.View style={[st.tabBar, barStyle]} /> : null}
          </Pressable>
        ))}
      </View>

      <View accessible accessibilityLabel={`${current.title}. ${current.caption}`} accessibilityLiveRegion="polite">
        {scene === 0 ? <LogScene t={t} /> : scene === 1 ? <FinishScene t={t} /> : <RecoverScene t={t} />}
        <View style={{ gap: 2, marginTop: space.md }}>
          <Text variant="headline" style={{ fontSize: 15 }}>
            {current.title}
          </Text>
          <Text variant="bodySm" color={colors.textMuted}>
            {current.caption}
          </Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center' },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardHigh },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.panel - 2, backgroundColor: colors.cardHigh, overflow: 'hidden', minHeight: 40, justifyContent: 'center' },
  tabOn: { backgroundColor: alpha(colors.violet, 0.22) },
  tabBar: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: colors.violet },
  stage: { minHeight: 120, justifyContent: 'center', padding: space.md, borderRadius: radius.panel, backgroundColor: colors.surface },
  mini: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: 6, borderRadius: radius.panel - 2, backgroundColor: colors.cardHigh },
  miniIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  checkOuter: { borderWidth: 2, borderColor: colors.textFaint, alignItems: 'center', justifyContent: 'center' },
  checkFill: { alignItems: 'center', justifyContent: 'center' },
  finger: { position: 'absolute', left: 14, top: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: alpha(colors.amber, 0.12) },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderColor: 'transparent' },
  center: { alignItems: 'center', justifyContent: 'center' },
  shieldDrop: { position: 'absolute', left: `${(5.5 / 7) * 100}%`, marginLeft: -11, top: 6 },
});
