import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Text } from '../../components/ui';
import { ApiError, publicRequest, type AuthResponse } from '../../lib/api';
import { haptic } from '../../lib/haptics';
import { useSession } from '../../lib/session';
import { alpha, colors, fonts, radius, space } from '../../theme/tokens';

const RESEND_SECONDS = 60;

/** Enter the emailed code. Verifies by itself once every digit is in. */
export default function Verify() {
  const params = useLocalSearchParams<{ email: string; length?: string }>();
  const email = params.email;
  const [length, setLength] = useState(() => Math.min(10, Math.max(6, Number(params.length) || 6)));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const t = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  const verify = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await publicRequest<AuthResponse>('/auth/email/verify', { email, code: value });
      void haptic.success();
      await useSession.getState().completeSignIn(res);
    } catch (e) {
      void haptic.warning();
      setError(e instanceof ApiError ? e.message : 'Could not reach Zenith. Check your connection.');
      setCode('');
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, length);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === length) void verify(digits);
  };

  const resend = async () => {
    setWait(RESEND_SECONDS);
    setError(null);
    setCode('');
    try {
      const res = await publicRequest<{ codeLength?: number }>('/auth/email/start', { email });
      if (res?.codeLength) setLength(res.codeLength);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not resend. Try again shortly.');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior="padding" style={st.wrap}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={st.back}>
          <Icon name="arrow-left" size={24} />
        </Pressable>

        <View style={{ gap: space.sm }}>
          <Text variant="display" accessibilityRole="header">
            Enter the code
          </Text>
          <View style={st.sentTo}>
            <Text variant="body" color={colors.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>
              Sent to <Text style={{ fontFamily: fonts.semibold }}>{email}</Text>
            </Text>
            <Pressable onPress={() => router.replace('/sign-in')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Change email">
              <Text variant="body" color={colors.violet} style={{ fontFamily: fonts.semibold }}>
                Change
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable onPress={() => input.current?.focus()} style={st.boxes} accessibilityLabel={`Code, ${length} digits`}>
          {Array.from({ length }).map((_, i) => {
            const filled = i < code.length;
            const active = i === code.length && !busy;
            return (
              <View key={i} style={[st.box, filled && st.boxFilled, active && st.boxActive, !!error && st.boxError]}>
                <Text variant="title" style={{ fontSize: length > 6 ? 20 : 24 }}>
                  {code[i] ?? ''}
                </Text>
              </View>
            );
          })}
          <TextInput
            ref={input}
            value={code}
            onChangeText={onChange}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            editable={!busy}
            maxLength={length}
            style={st.hidden}
            accessibilityLabel="Verification code"
          />
        </Pressable>

        <View style={st.status} accessibilityLiveRegion="polite">
          {busy ? (
            <>
              <ActivityIndicator color={colors.violet} />
              <Text variant="body" color={colors.textMuted}>
                Verifying…
              </Text>
            </>
          ) : error ? (
            <Text variant="bodySm" color={colors.red} style={{ textAlign: 'center' }}>
              {error}
            </Text>
          ) : null}
        </View>

        <Pressable onPress={resend} disabled={wait > 0 || busy} accessibilityRole="button" style={st.resend}>
          <Text variant="body" color={wait > 0 ? colors.textFaint : colors.violet} style={{ fontFamily: fonts.semibold }}>
            {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.sm, gap: space.xxl, maxWidth: 520, width: '100%', alignSelf: 'center' },
  back: { alignSelf: 'flex-start', minHeight: 44, minWidth: 44, justifyContent: 'center' },
  sentTo: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  boxes: { flexDirection: 'row', gap: space.sm, justifyContent: 'center' },
  box: { flex: 1, maxWidth: 52, aspectRatio: 0.82, borderRadius: radius.panel, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  boxFilled: { borderColor: alpha(colors.violet, 0.5) },
  boxActive: { borderColor: colors.violet, backgroundColor: alpha(colors.violet, 0.08) },
  boxError: { borderColor: alpha(colors.red, 0.6) },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  status: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  resend: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
});
