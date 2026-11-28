import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, IconTile, StackHeader, Text } from '../components/ui';
import { saveHabit } from '../db/repo';
import { useData } from '../hooks/useData';
import { refreshReminders, useUi } from '../lib/actions';
import { haptic } from '../lib/haptics';
import { LIBRARY_SECTIONS, TEMPLATES, type Template } from '../lib/templates';
import { alpha, categoryMeta, colors, gutter, radius, space } from '../theme/tokens';

/** Browse ready-made habits by goal, or create your own. */
export default function Library() {
  const habits = useData((s) => s.habits);
  const [added, setAdded] = useState<string[]>([]);
  const have = new Set(habits.filter((h) => !h.archivedDay).map((h) => h.name.toLowerCase()));

  const add = async (t: Template) => {
    const { key, blurb: _b, ...draft } = t;
    await saveHabit(draft);
    setAdded((a) => [...a, key]);
    void haptic.success();
    useUi.getState().showToast(`Added ${t.name}`);
    void refreshReminders();
  };

  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: gutter }}>
        <StackHeader title="Add a habit" />
      </View>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.push('/habit/new')} style={st.create} accessibilityRole="button" accessibilityLabel="Create your own habit">
          <IconTile icon="pencil-plus-outline" color={colors.violet} />
          <View style={{ flex: 1 }}>
            <Text variant="headline">Create your own</Text>
            <Text variant="bodySm" color={colors.textMuted}>
              Set your own goal and days.
            </Text>
          </View>
          <Icon name="chevron-right" color={colors.textMuted} />
        </Pressable>

        <Text variant="bodySm" color={colors.textMuted}>
          Or pick one below.
        </Text>

        {LIBRARY_SECTIONS.map((section) => {
          const items = TEMPLATES.filter((t) => t.category === section.category);
          const meta = categoryMeta[section.category];
          return (
            <View key={section.category} style={{ gap: space.sm }}>
              <Text variant="headline" color={colors.textMuted} style={{ fontSize: 15 }} accessibilityRole="header">
                {section.title}
              </Text>
              <View style={st.group}>
                {items.map((t, i) => {
                  const isAdded = added.includes(t.key) || have.has(t.name.toLowerCase());
                  return (
                    <View key={t.key}>
                      {i > 0 ? <View style={st.hairline} /> : null}
                      <View style={st.item}>
                        <IconTile icon={meta.icon} color={meta.color} size={36} />
                        <View style={{ flex: 1 }}>
                          <Text variant="body">{t.name}</Text>
                          <Text variant="caption" color={colors.textMuted}>
                            {t.blurb}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => add(t)}
                          disabled={isAdded}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={isAdded ? `${t.name} added` : `Add ${t.name}`}
                          style={[st.addBtn, isAdded && st.added]}
                        >
                          <Icon name={isAdded ? 'check' : 'plus'} size={18} color={isAdded ? colors.lime : colors.white} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, paddingBottom: 60, gap: space.lg },
  create: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.card, backgroundColor: alpha(colors.violet, 0.1), borderWidth: 1, borderColor: alpha(colors.violet, 0.35) },
  group: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 64 },
  addBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  added: { backgroundColor: alpha(colors.lime, 0.12) },
});
