import type { Category } from '@zenith/core';
import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const colors = {
  bg: '#0B0E13',
  surface: '#111419',
  card: '#161A21',
  cardHigh: '#1E222A',
  border: '#242932',
  text: '#ECEDF1',
  textMuted: '#9AA0AC',
  /** ≥4.5:1 on bg and card (WCAG AA for small text). */
  textFaint: '#7E8595',
  /** Reserved for "done": completed habits, finished days, streak success. */
  lime: '#CCFF00',
  cyan: '#00E5F0',
  /** Primary action colour. */
  violet: '#8B5CF6',
  indigo: '#6366F1',
  orange: '#FF6B35',
  amber: '#F5B700',
  green: '#22C55E',
  red: '#FF5A5F',
  white: '#FFFFFF',
} as const;

/** `#RRGGBB` + alpha (0–1) → `#RRGGBBAA`. */
export const alpha = (hex: string, a: number) =>
  `${hex}${Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')}`;

export const gradients = {
  primary: [colors.indigo, colors.violet] as const,
  lime: ['#D9FF4D', colors.lime] as const,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { card: 18, panel: 12, pill: 999 } as const;
export const gutter = 20;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
} as const;

export const type = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodySm: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Small sentence-case label (no all caps). */
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  stat: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, fontVariant: ['tabular-nums' as const] },
} as const;

export const categoryMeta: Record<Category, { label: string; color: string; icon: IconName }> = {
  fitness: { label: 'Fitness', color: colors.orange, icon: 'run' },
  hydration: { label: 'Hydration', color: colors.cyan, icon: 'water' },
  mind: { label: 'Mind', color: colors.violet, icon: 'brain' },
  nutrition: { label: 'Nutrition', color: colors.amber, icon: 'food-apple' },
  sleep: { label: 'Sleep', color: colors.indigo, icon: 'weather-night' },
  recovery: { label: 'Recovery', color: colors.green, icon: 'meditation' },
  custom: { label: 'Custom', color: colors.lime, icon: 'star-four-points' },
};
