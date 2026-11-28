import { emailSchema } from '@zenith/core';
import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, GradientButton, Icon, Text } from '../../components/ui';
import { ApiError, publicGet, publicRequest, type AuthResponse } from '../../lib/api';
import { OAuthCancelled, signInWithGoogle } from '../../lib/oauth';
import { useSession } from '../../lib/session';
import { alpha, colors, fonts, radius, space } from '../../theme/tokens';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'email' | 'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => {});
    // Show Google only when it is switched on in Supabase.
    publicGet<{ google: boolean }>('/auth/providers')
      .then((p) => setGoogleEnabled(p.google))
      .catch(() => {});
  }, []);

  const sendCode = async () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy('email');
    setError(null);
    try {
      const res = await publicRequest<{ codeLength?: number }>('/auth/email/start', { email: parsed.data });
      router.push({ pathname: '/verify', params: { email: parsed.data, length: String(res?.codeLength ?? 6) } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach Zenith. Check your connection.');
    } finally {
      setBusy(null);
    }
  };

  const withApple = async () => {
    setBusy('apple');
    setError(null);
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!cred.identityToken) throw new Error('No identity token');
      const fullName = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ') || null;
      const res = await publicRequest<AuthResponse>('/auth/apple', { identityToken: cred.identityToken, fullName });
      await useSession.getState().completeSignIn(res);
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') setError('Apple sign-in failed. Try email instead.');
    } finally {
      setBusy(null);
    }
  };

  const withGoogle = async () => {
    setBusy('google');
    setError(null);
    try {
      const tokens = await signInWithGoogle();
      const res = await publicRequest<AuthResponse>('/auth/oauth', tokens);
      await useSession.getState().completeSignIn(res);
    } catch (e) {
      if (e instanceof OAuthCancelled) return;
      setError(e instanceof ApiError ? e.message : 'Google sign-in failed. Try email instead.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <LinearGradient colors={[alpha(colors.violet, 0.28), 'transparent']} style={StyleSheet.absoluteFill} end={{ x: 0.5, y: 0.55 }} />
      <KeyboardAvoidingView behavior="padding" style={st.wrap}>
        <View style={{ gap: space.lg }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ alignSelf: 'flex-start', minHeight: 44, minWidth: 44, justifyContent: 'center' }}
          >
            <Icon name="arrow-left" size={24} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={st.logo}>
              <Icon name="pulse" size={26} color={colors.lime} />
            </View>
            <Text variant="title">Zenith</Text>
          </View>
          <Text variant="display" accessibilityRole="header">
            Sign in
          </Text>
          <Text variant="body" color={colors.textMuted}>
            We’ll email you a sign-in code.
          </Text>
        </View>

        <View style={{ gap: space.md }}>
          <Text variant="label" color={colors.textMuted} nativeID="email-label">
            Email
          </Text>
          <View style={st.inputWrap}>
            <Icon name="email-outline" size={20} color={colors.textMuted} />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textFaint}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="go"
              onSubmitEditing={sendCode}
              style={st.input}
              accessibilityLabel="Email address"
              accessibilityLabelledBy="email-label"
            />
          </View>
          {error ? (
            <Text variant="bodySm" color={colors.red} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <GradientButton label="Email me a code" icon="arrow-right" onPress={sendCode} loading={busy === 'email'} disabled={!!busy} />

          {appleAvailable || googleEnabled ? (
            <View style={st.divider}>
              <View style={st.rule} />
              <Text variant="bodySm" color={colors.textFaint}>
                or
              </Text>
              <View style={st.rule} />
            </View>
          ) : null}
          {appleAvailable ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={16}
              style={{ width: '100%', height: 52 }}
              onPress={withApple}
            />
          ) : null}
          {googleEnabled ? <Button label="Continue with Google" icon="google" onPress={withGoogle} disabled={!!busy} /> : null}

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: space.xxl, paddingVertical: space.xl, justifyContent: 'space-between', maxWidth: 560, width: '100%', alignSelf: 'center' },
  logo: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel + 2,
    paddingHorizontal: space.lg,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 16, paddingVertical: 16 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
});
