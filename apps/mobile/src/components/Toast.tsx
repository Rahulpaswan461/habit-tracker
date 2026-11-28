import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUi } from '../lib/actions';
import { colors, radius, space } from '../theme/tokens';
import { Icon, Text } from './ui';

/** Short confirmation above the tab bar after logging something. */
export function Toast() {
  const toast = useUi((s) => s.toast);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useUi.setState((s) => (s.toast?.id === toast.id ? { toast: null } : s)), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      style={[st.toast, { bottom: insets.bottom + 78 }]}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
    >
      <Icon name="check-circle" size={18} color={colors.lime} />
      <Text variant="label" style={{ flexShrink: 1 }}>
        {toast.message}
      </Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: space.xl,
    right: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.panel + 2,
    backgroundColor: colors.cardHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
