import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';
import { getMeta } from '../db/repo';
import { colors, space } from '../theme/tokens';
import { GradientButton, Icon, Text } from './ui';

const RELOCK_AFTER_MS = 30_000;

/** Full-screen lock when the user turned on app lock in Profile. */
export function LockGate() {
  const [locked, setLocked] = useState(false);
  const backgroundedAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Zenith', disableDeviceFallback: false });
    if (res.success) setLocked(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if ((await getMeta('appLock')) === '1' && !cancelled) {
        setLocked(true);
        void unlock();
      }
    })();
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background') backgroundedAt.current = Date.now();
      if (state === 'active' && backgroundedAt.current && Date.now() - backgroundedAt.current > RELOCK_AFTER_MS) {
        backgroundedAt.current = null;
        if ((await getMeta('appLock')) === '1') {
          setLocked(true);
          void unlock();
        }
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [unlock]);

  if (!locked) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={() => {}}>
      <View style={st.wrap}>
        <Icon name="lock-outline" size={48} color={colors.violet} />
        <Text variant="title">Zenith is locked</Text>
        <Text variant="body" color={colors.textMuted} style={{ textAlign: 'center' }}>
          Use Face ID, fingerprint or passcode.
        </Text>
        <View style={{ alignSelf: 'stretch', marginTop: space.lg }}>
          <GradientButton label="Unlock" icon="fingerprint" onPress={unlock} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xxxl },
});
