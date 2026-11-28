import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useUi } from '../lib/actions';
import { alpha, colors, gradients, radius, space } from '../theme/tokens';
import { GradientButton, Icon, Text } from './ui';

const COPY = {
  day: { icon: 'check-decagram' as const, title: 'Day complete', body: 'Every habit done.' },
  milestone: { icon: 'fire' as const, title: 'Milestone', body: 'Keep it going.' },
  recovered: { icon: 'shield-check' as const, title: 'Streak saved', body: 'Yesterday is covered.' },
};

export function CelebrationModal() {
  const c = useUi((s) => s.celebration);
  const close = () => useUi.getState().celebrate(null);
  const pop = useSharedValue(0.6);
  const glow = useSharedValue(0.4);

  useEffect(() => {
    if (!c) return;
    pop.value = withSequence(withTiming(0.6, { duration: 0 }), withSpring(1, { damping: 8, stiffness: 140 }));
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 900 }), withTiming(0.4, { duration: 900 })), -1);
  }, [c, pop, glow]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  if (!c) return null;
  const copy = COPY[c.kind];
  const color = c.kind === 'recovered' ? colors.cyan : c.kind === 'milestone' ? colors.amber : colors.lime;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <View style={st.backdrop}>
        <View style={st.sheet}>
          <View style={{ alignItems: 'center', justifyContent: 'center', height: 130 }}>
            <Animated.View style={[st.glow, { backgroundColor: alpha(color, 0.25) }, glowStyle]} />
            <Animated.View style={[st.badge, { borderColor: alpha(color, 0.6), backgroundColor: alpha(color, 0.14) }, iconStyle]}>
              <Icon name={copy.icon} size={48} color={color} />
            </Animated.View>
          </View>
          <Text variant="label" color={color} style={{ textAlign: 'center' }}>
            {copy.title}
          </Text>
          <Text variant="display" style={{ textAlign: 'center' }}>
            {c.streak > 0 ? `${c.streak}-day streak` : 'Nice work'}
          </Text>
          <Text variant="body" color={colors.textMuted} style={{ textAlign: 'center' }}>
            {copy.body}
          </Text>
          <View style={{ height: space.sm }} />
          <GradientButton label="Keep going" onPress={close} colorsOverride={c.kind === 'day' ? gradients.primary : undefined} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,7,10,0.8)', justifyContent: 'center', padding: space.xxl },
  sheet: { backgroundColor: colors.card, borderRadius: radius.card + 8, borderWidth: 1, borderColor: colors.border, padding: space.xxl, gap: space.sm },
  glow: { position: 'absolute', width: 140, height: 140, borderRadius: 70 },
  badge: { width: 96, height: 96, borderRadius: 30, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
