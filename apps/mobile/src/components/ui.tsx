import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { alpha, colors, fonts, gutter, radius, space, type, type IconName } from '../theme/tokens';

type Variant = keyof typeof type;

/** Big headings scale less so long words don't break layouts; body text scales further. */
const MAX_SCALE: Partial<Record<Variant, number>> = { display: 1.4, stat: 1.3, title: 1.6 };

export function Text({ variant = 'body', color, style, ...rest }: TextProps & { variant?: Variant; color?: string }) {
  return (
    <RNText
      maxFontSizeMultiplier={MAX_SCALE[variant] ?? 2}
      {...rest}
      style={[type[variant] as TextStyle, { color: color ?? colors.text }, style]}
    />
  );
}

/** Icons are decorative: hidden from screen readers (the surrounding text or control carries the meaning). */
export function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} accessibilityElementsHidden importantForAccessibility="no" />;
}

export function Screen({ children, scroll = true, ...rest }: { children: ReactNode; scroll?: boolean } & ScrollViewProps) {
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false} {...rest}>
          {children}
        </ScrollView>
      ) : (
        <View style={[s.scrollContent, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Large left-aligned screen title with an optional subtitle and trailing element. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={s.header}>
      <View style={{ flex: 1, gap: 2 }}>
        {subtitle ? (
          <Text variant="label" color={colors.textMuted}>
            {subtitle}
          </Text>
        ) : null}
        <Text variant="display" numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

/** Header for pushed screens: back button, title, optional trailing element. */
export function StackHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <View style={s.stackHeader}>
      <Pressable onPress={back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.backBtn}>
        <Icon name="arrow-left" size={24} />
      </Pressable>
      <Text variant="headline" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }} accessibilityRole="header">
        {title}
      </Text>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/** @deprecated kept for older screens; use ScreenHeader. */
export function Header({ title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return <ScreenHeader title={title} right={right} />;
}

export function Card({ children, style, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  return <View style={[s.card, accent && { borderColor: alpha(accent, 0.35), backgroundColor: alpha(accent, 0.07) }, style]}>{children}</View>;
}

/** Small sentence-case label above content. */
export function Eyebrow({ children, color = colors.textMuted }: { children: ReactNode; color?: string }) {
  return (
    <Text variant="label" color={color}>
      {children}
    </Text>
  );
}

export function Tag({ label, color }: { label: string; color: string }) {
  return (
    <Text variant="caption" color={color}>
      {label}
    </Text>
  );
}

export function Chip({ label, active, color = colors.violet, onPress, dot }: { label: string; active?: boolean; color?: string; onPress?: () => void; dot?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[s.chip, active ? { backgroundColor: alpha(color, 0.2), borderColor: alpha(color, 0.55) } : null]}
    >
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      <Text variant="label" color={active ? colors.text : colors.textMuted}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ProgressBar({ value, color, height = 4 }: { value: number; color: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={[s.track, { height, borderRadius: height }]}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

export function IconTile({ icon, color, size = 40, filled }: { icon: IconName; color: string; size?: number; filled?: boolean }) {
  return (
    <View
      style={[s.tile, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: filled ? color : alpha(color, 0.14) }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={size * 0.5} color={filled ? colors.bg : color} />
    </View>
  );
}

/** Primary action button (solid violet). */
export function GradientButton({ label, icon, onPress, loading, disabled }: { label: string; icon?: IconName; onPress?: () => void; loading?: boolean; disabled?: boolean; colorsOverride?: readonly [string, string] }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [s.primary, { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }]}
    >
      {loading ? <ActivityIndicator color={colors.white} /> : icon ? <Icon name={icon} size={20} color={colors.white} /> : null}
      <Text variant="headline" color={colors.white}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Button({ label, icon, onPress, tone = 'neutral', small, disabled, ...rest }: { label: string; icon?: IconName; tone?: 'neutral' | 'danger' | 'accent'; small?: boolean; disabled?: boolean } & Omit<PressableProps, 'children'>) {
  const fg = tone === 'danger' ? colors.red : tone === 'accent' ? colors.cyan : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        small && { paddingVertical: 8, paddingHorizontal: 14, minHeight: 44 },
        tone === 'accent' && { borderColor: alpha(colors.cyan, 0.4), backgroundColor: alpha(colors.cyan, 0.08) },
        tone === 'danger' && { borderColor: alpha(colors.red, 0.3), backgroundColor: 'transparent' },
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
      {...rest}
    >
      {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text variant={small ? 'label' : 'headline'} color={fg} style={small ? undefined : { fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function StreakBadge({ days }: { days: number }) {
  const active = days > 0;
  return (
    <View style={[s.streak, active && { backgroundColor: alpha(colors.amber, 0.12) }]} accessibilityLabel={`${days} day streak`}>
      <Icon name="fire" size={16} color={active ? colors.amber : colors.textFaint} />
      <Text variant="label" color={active ? colors.amber : colors.textMuted}>
        {days}
      </Text>
    </View>
  );
}

export function Avatar({ name, size = 40 }: { name: string | null | undefined; size?: number }) {
  const initial = (name?.trim()[0] ?? 'Z').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(colors.violet, 0.22) }}>
      <Text variant="headline" color={colors.violet} style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}>
        {initial}
      </Text>
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={s.sectionTitle}>
      <Text variant="headline" color={colors.textMuted} style={{ fontSize: 15 }} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

/** Settings-style row: icon, title, optional detail, and a trailing element or chevron. */
export function ListRow({
  icon,
  color = colors.textMuted,
  title,
  detail,
  right,
  onPress,
  destructive,
}: {
  icon?: IconName;
  color?: string;
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
}) {
  const body = (
    <>
      {icon ? <IconTile icon={icon} color={destructive ? colors.red : color} size={34} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body" color={destructive ? colors.red : colors.text} style={{ fontFamily: fonts.medium }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="bodySm" color={colors.textMuted}>
            {detail}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" color={colors.textFaint} /> : null)}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.listRow, pressed && { opacity: 0.6 }]}>
      {body}
    </Pressable>
  ) : (
    <View style={s.listRow}>{body}</View>
  );
}

/** A titled group of rows inside one card, separated by hairlines. */
export function Group({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={{ gap: space.sm }}>
      {title ? <SectionTitle title={title} /> : null}
      <View style={s.group}>
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 ? <View style={s.hairline} /> : null}
            {child}
          </View>
        ))}
      </View>
      {footer ? (
        <Text variant="bodySm" color={colors.textFaint} style={{ paddingHorizontal: space.xs }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: gutter, paddingBottom: 120, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md, paddingBottom: space.xs },
  stackHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.sm, minHeight: 52 },
  backBtn: { width: 44, height: 44, justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  track: { backgroundColor: colors.cardHigh, overflow: 'hidden', flex: 1 },
  tile: { alignItems: 'center', justifyContent: 'center' },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingVertical: 15, borderRadius: radius.panel + 2, backgroundColor: colors.violet, minHeight: 52 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: radius.panel + 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    minHeight: 46,
  },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.card },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm, paddingHorizontal: space.xs },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 56 },
  group: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 62 },
});
