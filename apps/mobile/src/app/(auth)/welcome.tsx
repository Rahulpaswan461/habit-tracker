import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HowItWorks } from '../../components/HowItWorks';
import { StreakComparison } from '../../components/StreakComparison';
import { GradientButton, Icon, Text } from '../../components/ui';
import { alpha, colors, gutter, radius, space, type IconName } from '../../theme/tokens';

/**
 * First screen for signed-out people: what Zenith is and the problem it solves,
 * before asking for an email. One scrolling page (no hidden slides) so screen
 * readers and large text reach everything.
 */
export default function Welcome() {
  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <View style={st.brand}>
          <View style={st.logo}>
            <Icon name="pulse" size={24} color={colors.lime} />
          </View>
          <Text variant="title">Zenith</Text>
        </View>

        <View style={{ gap: space.md }}>
          <Text variant="display" style={st.headline} accessibilityRole="header">
            The habit tracker that forgives a bad day.
          </Text>
          <Text variant="body" color={colors.textMuted} style={st.lede}>
            Miss a day without losing your streak.
          </Text>
        </View>

        <HowItWorks />

        <View style={st.chartCard}>
          <StreakComparison />
        </View>

        <View style={{ gap: space.lg }}>
          <Feature icon="gesture-tap" color={colors.violet} title="One-tap logging" body="Steps fill in from Health." />
          <Feature icon="shield-check" color={colors.cyan} title="Streak shields" body="Earn one every 10 perfect days." />
          <Feature icon="chart-line" color={colors.orange} title="Clear progress" body="Trends, calendar and milestones." />
        </View>

        <Text variant="bodySm" color={colors.textFaint} style={{ textAlign: 'center' }}>
          Free. Your data is never sold.
        </Text>
      </ScrollView>

      <View style={st.footer}>
        <GradientButton label="Get started" onPress={() => router.push('/sign-in')} />
        <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" style={st.secondary} hitSlop={8}>
          <Text variant="headline" color={colors.textMuted} style={{ fontSize: 15 }}>
            Sign in
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Feature({ icon, color, title, body }: { icon: IconName; color: string; title: string; body: string }) {
  return (
    <View style={st.feature} accessible accessibilityLabel={`${title}. ${body}`}>
      <View style={[st.featureIcon, { backgroundColor: alpha(color, 0.14) }]}>
        <Icon name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="bodySm" color={colors.textMuted}>
          {body}
        </Text>
      </View>
    </View>
  );
}





const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingTop: space.lg, paddingBottom: space.xxxl, gap: space.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 44, height: 44, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  headline: { fontSize: 32, lineHeight: 38 },
  lede: { fontSize: 16, lineHeight: 24 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  featureIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chartCard: { padding: space.lg, borderRadius: radius.card, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  footer: { paddingHorizontal: gutter, paddingTop: space.md, paddingBottom: space.sm, gap: space.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  secondary: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});

