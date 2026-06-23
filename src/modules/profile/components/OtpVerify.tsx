// OTP self-verification for a changed email / phone (demo code 123456).
// Bottom-sheet modal with 6 single-digit boxes + auto-advance + resend timer.
import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from '../Icons';
import { FONTS, inkOn, ORANGE, ST, T } from '../theme';
import { mMaskEmail, mMaskPhone } from '../validation';

const DEMO = '123456';

export const OtpVerify = ({
  channel,
  target,
  onClose,
  onVerified,
  verify,
  onResend,
}: {
  channel: 'sms' | 'email';
  target: string;
  onClose: () => void;
  onVerified: () => void;
  /** Real backend check; rejects (with an optional .message) on a wrong code. */
  verify?: (code: string) => Promise<unknown>;
  /** Re-trigger the backend to send a fresh code. */
  onResend?: () => Promise<unknown> | void;
}): JSX.Element => {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(30);
  const [sent, setSent] = useState(1);
  const [busy, setBusy] = useState(false);
  const refs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  // ⚠️ PLATFORM: Android hardware back closes the sheet (parity with the native
  // Modal's onRequestClose); no-op on iOS (no hardware back).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const masked = channel === 'sms' ? mMaskPhone(target) : mMaskEmail(target);
  const Chan: ComponentType<IconProps> = channel === 'sms' ? Icon.phone : Icon.mail;

  const setDigit = (i: number, ch: string): void => {
    const d = ch.replace(/\D/g, '').slice(-1);
    const arr = code.padEnd(6, ' ').split('');
    arr[i] = d || ' ';
    setCode(arr.join('').replace(/ /g, ''));
    setErr('');
    if (d && i < 5) refs.current[i + 1]?.focus();
  };

  const submit = async (): Promise<void> => {
    if (code.length < 6) {
      setErr('Enter the full 6-digit code');
      return;
    }
    // Real backend verification when wired; demo code otherwise.
    if (verify) {
      if (busy) return;
      setBusy(true);
      setErr('');
      try {
        await verify(code);
        onVerified();
      } catch (e) {
        const msg = (e as { message?: unknown })?.message;
        setErr(typeof msg === 'string' && msg ? msg : 'That code is incorrect. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (code === DEMO) onVerified();
    else setErr('That code is incorrect. Please try again.');
  };
  const resend = async (): Promise<void> => {
    if (left > 0 || busy) return;
    if (onResend) {
      setBusy(true);
      try {
        await onResend();
      } catch {
        // a failed resend surfaces via the global error popup; keep the sheet open
      } finally {
        setBusy(false);
      }
    }
    setSent((n) => n + 1);
    setLeft(30);
    setErr('');
    setCode('');
  };

  return (
    // Absolute-fill JS overlay (mandated pattern, like <DialogHost/>) instead of a
    // root RN <Modal> — rendered as the last child of the full-screen ProfileScreen.
    <View style={styles.overlayRoot}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.sheet}>
            <View style={styles.head}>
              <View style={styles.headIcon}>
                <Chan size={18} color={ORANGE.solid} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  Verify your {channel === 'sms' ? 'mobile number' : 'email'}
                </Text>
                <Text style={styles.sub}>
                  We sent a code to <Text style={styles.subStrong}>{masked}</Text>
                </Text>
              </View>
              <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            </View>

            <View style={styles.body}>
              <Text style={styles.boxLabel}>Enter 6-digit code</Text>
              <View style={styles.boxes}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <TextInput
                    key={i}
                    ref={(r) => {
                      refs.current[i] = r;
                    }}
                    value={code[i] ?? ''}
                    onChangeText={(ch) => setDigit(i, ch)}
                    onKeyPress={({ nativeEvent }) => {
                      if (nativeEvent.key === 'Backspace' && !code[i] && i > 0)
                        refs.current[i - 1]?.focus();
                    }}
                    keyboardType="number-pad"
                    maxLength={1}
                    style={[
                      styles.box,
                      { borderColor: err ? ST.danger : code[i] ? ORANGE.solid : T.line },
                    ]}
                  />
                ))}
              </View>
              {err ? (
                <View style={styles.errRow}>
                  <Icon.x size={11} color={ST.danger} />
                  <Text style={styles.errText}>{err}</Text>
                </View>
              ) : null}

              <View style={styles.resendRow}>
                <Text style={styles.resendMuted}>
                  Didn&apos;t get it?{' '}
                  {left > 0 ? <Text style={styles.resendDim}>Resend in {left}s</Text> : null}
                </Text>
                {left <= 0 ? (
                  <Touchable
                    accessibilityLabel="Resend code"
                    onPress={resend}
                    style={styles.resendBtn}
                  >
                    <Icon.refresh size={12} color={ORANGE.solid} />
                    <Text style={styles.resendText}>Resend</Text>
                  </Touchable>
                ) : null}
                {sent > 1 ? <Text style={styles.sentText}>Sent {sent}×</Text> : null}
              </View>

              <View style={styles.actions}>
                <Touchable accessibilityLabel="Verify" onPress={submit} style={styles.verifyBtn}>
                  <Icon.check size={15} color={inkOn(ORANGE.solid)} />
                  <Text style={[styles.verifyText, { color: inkOn(ORANGE.solid) }]}>Verify</Text>
                </Touchable>
                <Touchable accessibilityLabel="Later" onPress={onClose} style={styles.laterBtn}>
                  <Text style={styles.laterText}>Later</Text>
                </Touchable>
              </View>
              <View style={styles.demoNote}>
                <Text style={styles.demoText}>
                  Demo flow — enter <Text style={styles.demoCode}>123456</Text> to confirm.
                </Text>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: { ...StyleSheet.absoluteFillObject, zIndex: 100 },
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(18,16,14,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  headIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontFamily: FONTS.serif, color: T.ink },
  sub: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  subStrong: { color: T.ink, fontFamily: FONTS.sansSemibold },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 16 },
  boxLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 9,
  },
  boxes: { flexDirection: 'row', gap: 7, justifyContent: 'space-between' },
  box: {
    flex: 1,
    height: 50,
    textAlign: 'center',
    borderWidth: 1.5,
    borderRadius: 11,
    fontFamily: FONTS.monoBold,
    fontSize: 19,
    color: T.ink,
    backgroundColor: T.bg,
  },
  errRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  errText: { fontSize: 11.5, color: ST.danger },
  resendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 13 },
  resendMuted: { flex: 1, fontSize: 11.5, color: T.muted },
  resendDim: { color: T.mutedSoft },
  resendBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  resendText: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: ORANGE.ink },
  sentText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  verifyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 10,
    backgroundColor: ORANGE.solid,
  },
  verifyText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold },
  laterBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  demoNote: {
    marginTop: 11,
    backgroundColor: T.surfaceAlt,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  demoText: { fontSize: 10.5, color: T.mutedSoft, textAlign: 'center' },
  demoCode: { fontFamily: FONTS.monoBold, color: T.muted },
});
