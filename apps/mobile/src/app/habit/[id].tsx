import {
  CATEGORIES,
  EVERY_DAY,
  goalOf,
  habitFormError,
  TIMES_OF_DAY,
  WEEKDAY_NAMES,
  WEEKDAYS,
  type Category,
  type HabitKind,
  type TimeOfDay,
} from '@zenith/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Eyebrow, GradientButton, Icon, Row, Text } from '../../components/ui';
import { archiveHabit, deleteHabit, getHabit, saveHabit } from '../../db/repo';
import { useData, valueOf } from '../../hooks/useData';
import { logValue, refreshReminders } from '../../lib/actions';
import { formatNumber, timeOfDayLabel } from '../../lib/format';
import { alpha, categoryMeta, colors, fonts, radius, space } from '../../theme/tokens';

/** Back if there is a previous screen; otherwise home (e.g. opened from a link). */
function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

const KINDS: { kind: HabitKind; label: string; icon: Parameters<typeof Icon>[0]['name']; unit: string | null }[] = [
  { kind: 'check', label: 'Yes / no', icon: 'check-circle-outline', unit: null },
  { kind: 'count', label: 'Amount', icon: 'counter', unit: 'ml' },
  { kind: 'duration', label: 'Minutes', icon: 'timer-outline', unit: 'min' },
  { kind: 'steps', label: 'Steps', icon: 'walk', unit: 'steps' },
];

/** "Every day", "Weekdays", "Weekends" or e.g. "Mon, Wed, Fri". */
function scheduleSummary(mask: number) {
  if (mask === EVERY_DAY) return 'Every day';
  if (mask === WEEKDAYS) return 'Weekdays';
  if (mask === 0b1100000) return 'Weekends';
  if (mask === 0) return 'No days picked';
  return WEEKDAY_NAMES.filter((_, i) => mask & (1 << i)).map((d) => d.slice(0, 3)).join(', ');
}

export default function HabitEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const data = useData();
  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('fitness');
  const [kind, setKind] = useState<HabitKind>('check');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState<string | null>(null);
  const [increment, setIncrement] = useState('');
  const [days, setDays] = useState(EVERY_DAY);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('anytime');
  const [reminder, setReminder] = useState('');
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    void getHabit(id).then((h) => {
      if (!h) return goBack();
      setName(h.name);
      setCategory(h.category);
      setKind(h.kind);
      setTarget(String(h.target));
      setUnit(h.unit);
      setIncrement(h.increment ? String(h.increment) : '');
      setDays(h.scheduleDays);
      setTimeOfDay(h.timeOfDay);
      setReminder(h.reminderTime ?? '');
      setArchived(!!h.archivedDay);
      setLoaded(true);
    });
  }, [id, isNew]);

  const pickKind = (k: (typeof KINDS)[number]) => {
    setKind(k.kind);
    setUnit(k.unit);
    if (k.kind === 'check') setTarget('1');
    if (k.kind === 'steps') {
      setTarget('8000');
      setCategory('fitness');
    }
    if (k.kind === 'duration' && target === '1') setTarget('20');
    if (k.kind === 'count' && target === '1') setTarget('2000');
  };

  const save = async () => {
    const draft = {
      id: isNew ? undefined : id,
      name: name.trim(),
      category,
      kind,
      target: kind === 'check' ? 1 : Number(target),
      unit: kind === 'check' ? null : unit?.trim() || null,
      increment: kind === 'count' || kind === 'duration' ? (increment ? Number(increment) : null) : null,
      scheduleDays: days,
      timeOfDay,
      reminderTime: reminder.trim() || null,
    };
    // Same rules the server applies when this habit syncs.
    const problem = habitFormError(draft);
    if (problem) {
      setError(problem);
      return;
    }
    await saveHabit(draft);
    await refreshReminders();
    goBack();
  };

  const remove = () =>
    Alert.alert('Delete habit?', 'History is deleted everywhere. Archive to keep it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteHabit(id);
          await refreshReminders();
          goBack();
        },
      },
    ]);

  const habit = data.habits.find((h) => h.id === id);
  const todayValue = habit ? valueOf(data, habit.id, data.today) : 0;
  const step = habit?.increment ?? (habit?.kind === 'steps' ? 500 : 1);

  if (!loaded) return null;
  const meta = categoryMeta[category];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={st.top}>
          <Pressable onPress={() => goBack()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
          <Text variant="headline">{isNew ? 'New habit' : 'Edit habit'}</Text>
          <View style={{ width: 24 }} />
        </Row>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          {habit && habit.kind !== 'check' ? (
            <View style={[st.today, { borderColor: alpha(meta.color, 0.4) }]}>
              <Eyebrow color={meta.color}>Today</Eyebrow>
              <Row style={{ justifyContent: 'space-between' }}>
                <Pressable onPress={() => logValue(habit, data.today, Math.max(0, todayValue - step))} style={st.stepBtn} accessibilityLabel="Decrease today's value">
                  <Icon name="minus" />
                </Pressable>
                <Text variant="stat">
                  {formatNumber(todayValue)}
                  <Text variant="body" color={colors.textMuted}>
                    {' '}
                    / {formatNumber(goalOf(habit))} {habit.unit ?? ''}
                  </Text>
                </Text>
                <Pressable onPress={() => logValue(habit, data.today, todayValue + step)} style={st.stepBtn} accessibilityLabel="Increase today's value">
                  <Icon name="plus" />
                </Pressable>
              </Row>
            </View>
          ) : null}

          <Field label="Name">
            <TextInput value={name} onChangeText={setName} placeholder="e.g. Read 20 minutes" placeholderTextColor={colors.textFaint} style={st.input} maxLength={80} autoFocus={isNew} />
          </Field>

          <Field label="Type">
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              {KINDS.map((k) => (
                <Pressable key={k.kind} onPress={() => pickKind(k)} style={[st.option, kind === k.kind && st.optionOn]} accessibilityRole="radio" accessibilityState={{ selected: kind === k.kind }}>
                  <Icon name={k.icon} size={18} color={kind === k.kind ? colors.white : colors.textMuted} />
                  <Text variant="bodySm" color={kind === k.kind ? colors.white : colors.textMuted} style={{ fontFamily: fonts.semibold }}>
                    {k.label}
                  </Text>
                </Pressable>
              ))}
            </Row>
          </Field>

          {kind !== 'check' ? (
            <Row style={{ gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Field label={kind === 'steps' ? 'Daily step goal' : kind === 'duration' ? 'Daily goal (minutes)' : 'Daily goal'}>
                  <TextInput value={target} onChangeText={setTarget} keyboardType="numeric" style={st.input} />
                </Field>
              </View>
              {kind === 'count' ? (
                <View style={{ flex: 1 }}>
                  <Field label="Unit">
                    <TextInput value={unit ?? ''} onChangeText={setUnit} placeholder="ml, pages…" placeholderTextColor={colors.textFaint} style={st.input} maxLength={16} />
                  </Field>
                </View>
              ) : null}
              {kind === 'count' || kind === 'duration' ? (
                <View style={{ flex: 1 }}>
                  <Field label="Quick add">
                    <TextInput value={increment} onChangeText={setIncrement} keyboardType="numeric" placeholder="250" placeholderTextColor={colors.textFaint} style={st.input} />
                  </Field>
                </View>
              ) : null}
            </Row>
          ) : null}

          <Field label="Category">
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              {CATEGORIES.map((c) => {
                const m = categoryMeta[c];
                const on = category === c;
                return (
                  <Pressable key={c} onPress={() => setCategory(c)} style={[st.option, on && { backgroundColor: alpha(m.color, 0.2), borderColor: m.color }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <Icon name={m.icon} size={16} color={on ? m.color : colors.textMuted} />
                    <Text variant="bodySm" color={on ? colors.text : colors.textMuted} style={{ fontFamily: fonts.semibold }}>
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </Row>
          </Field>

          <Field label="Which days?">
            <Text variant="bodySm" color={colors.textMuted}>
              {scheduleSummary(days)}
            </Text>
            <Row style={{ gap: 6 }}>
              {WEEKDAY_NAMES.map((d, i) => {
                const on = (days & (1 << i)) !== 0;
                return (
                  <Pressable key={d} onPress={() => setDays(days ^ (1 << i))} style={[st.day, on && st.dayOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={d}>
                    <Text variant="bodySm" color={on ? colors.white : colors.textMuted} style={{ fontFamily: fonts.bold }}>
                      {d.slice(0, 3)}
                    </Text>
                  </Pressable>
                );
              })}
            </Row>
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              <Button label="Every day" small onPress={() => setDays(EVERY_DAY)} />
              <Button label="Weekdays" small onPress={() => setDays(WEEKDAYS)} />
              <Button label="Weekends" small onPress={() => setDays(0b1100000)} />
            </Row>
          </Field>

          <Field label="Time of day">
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              {TIMES_OF_DAY.map((t) => (
                <Pressable key={t} onPress={() => setTimeOfDay(t)} style={[st.option, timeOfDay === t && st.optionOn]} accessibilityRole="radio" accessibilityState={{ selected: timeOfDay === t }}>
                  <Text variant="bodySm" color={timeOfDay === t ? colors.white : colors.textMuted} style={{ fontFamily: fonts.semibold }}>
                    {timeOfDayLabel(t)}
                  </Text>
                </Pressable>
              ))}
            </Row>
          </Field>

          <Field label="Reminder (optional)">
            <TextInput value={reminder} onChangeText={setReminder} placeholder="07:30" placeholderTextColor={colors.textFaint} keyboardType="numbers-and-punctuation" style={st.input} maxLength={5} />
          </Field>

          {error ? (
            <Text variant="bodySm" color={colors.red} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <GradientButton label={isNew ? 'Create habit' : 'Save changes'} icon="check" onPress={save} />
          {!isNew ? (
            <Row style={{ gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Button
                  label={archived ? 'Restore' : 'Archive'}
                  icon={archived ? 'archive-arrow-up-outline' : 'archive-outline'}
                  onPress={async () => {
                    await archiveHabit(id, !archived);
                    await refreshReminders();
                    goBack();
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Delete" icon="delete-outline" tone="danger" onPress={remove} />
              </View>
            </Row>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Eyebrow>{label}</Eyebrow>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  top: { justifyContent: 'space-between', paddingHorizontal: space.xl, paddingVertical: space.md },
  body: { padding: space.xl, gap: space.xl, paddingBottom: 60 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.panel, paddingHorizontal: space.lg, paddingVertical: 14, color: colors.text, fontFamily: fonts.medium, fontSize: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  optionOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  day: { flex: 1, aspectRatio: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  dayOn: { backgroundColor: colors.violet, borderColor: colors.violet },
  today: { gap: space.sm, padding: space.lg, borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.card },
  stepBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardHigh, borderWidth: 1, borderColor: colors.border },
});
