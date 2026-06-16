// Password reset / set flow, wired to the real API.
//   reset (forgot password): Identify → Verify → New password
//   set   (force change, next=password_setup): Verify → New password  (identity known)
// Flow: sendOtp(op_type=2) → studentLogin(login_type=2, otp) → resetPassword → session.
// Failures: "Multiple incorrect attempts" → inline lock timer; else "Alert" popup.
import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, type TextInput, View } from 'react-native';

import { Touchable } from '@core/components';
import { secondsUntilIST, showAlert, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { useEstablishSession } from '../hooks/useLogin';
import { authApi } from '../services/authApi';
import { FONTS, ST, T, TONE } from '../theme';
import type { OtpChannel, UserNameType } from '../types';
import { AlertRow, Field, OtpRow, PrimaryButton, TextField } from './parts';

const fmt = (s: number): string =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

interface Identifier {
  userName: string;
  userNameType: UserNameType;
}

export const PasswordReset = ({
  variant,
  identifier,
  preVerified,
  onBack,
  onDone,
  onRelogin,
}: {
  variant: 'set' | 'reset';
  identifier?: Identifier;
  /** SET flow only: the OTP was already verified (e.g. password_setup right after
   *  an OTP login) → open directly at "New password", skip the OTP step. */
  preVerified?: boolean;
  onBack: () => void;
  onDone: () => void;
  /** Called when the server returns next='login' — send the user back to the
   *  password sign-in screen (with a success banner) to re-authenticate. */
  onRelogin?: (identifier?: Identifier, message?: string) => void;
}): JSX.Element => {
  const establish = useEstablishSession();
  const isSet = variant === 'set';

  // SET flow starts at Verify (2); if the OTP is already verified, jump to New
  // password (3). Reset flow always starts at Identify (1).
  const [step, setStep] = useState(isSet ? (preVerified ? 3 : 2) : 1);
  const [roll, setRoll] = useState('');
  const [channel, setChannel] = useState<OtpChannel>('sms');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpLeft, setOtpLeft] = useState(0);
  const [resends, setResends] = useState(0);
  const [np, setNp] = useState('');
  const [np2, setNp2] = useState('');
  const [showNp, setShowNp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);
  const otpRefs = useRef<(TextInput | null)[]>([]);
  const np2Ref = useRef<TextInput | null>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    if (otpLeft <= 0) return;
    const t = setTimeout(() => setOtpLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [otpLeft]);
  useEffect(() => {
    if (lockLeft <= 0) return;
    const t = setTimeout(() => setLockLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [lockLeft]);

  const ident = (): Identifier | null => {
    if (isSet && identifier) return identifier;
    if (!roll.trim()) {
      showAlert('Enter your roll number to continue.');
      return null;
    }
    return { userName: roll.trim(), userNameType: 'roll_number' };
  };

  const requestCode = async (id: Identifier, deviceType: string): Promise<void> => {
    setBusy(true);
    try {
      const res = await authApi.sendOtp({ ...id, opType: 2, deviceType });
      if (res.data?.next === 'otp_verification' || res.data?.next === 'otp_verify') {
        setOtp(['', '', '', '', '', '']);
        setOtpLeft(30);
        setResends((r) => r + 1);
        setStep(2);
        showToast(res.message || 'OTP sent');
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
      } else {
        showAlert(res.message);
      }
    } catch {
      showAlert('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // SET flow: identity already known → auto-request the OTP once on mount.
  // Skipped when preVerified (OTP already done) — we open at "New password".
  useEffect(() => {
    if (isSet && identifier && !preVerified && !autoSent.current) {
      autoSent.current = true;
      void requestCode(identifier, '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendCode = (): void => {
    const id = ident();
    if (id) void requestCode(id, channel === 'sms' ? 'mobile' : 'email');
  };

  const resend = (): void => {
    if (resends >= 3) {
      showAlert('Resend limit reached. Please try again later.');
      return;
    }
    const id = ident();
    if (id) void requestCode(id, isSet ? '' : channel === 'sms' ? 'mobile' : 'email');
  };

  const verify = async (): Promise<void> => {
    if (busy || lockLeft > 0) return;
    if (otp.join('').length < 6) {
      showAlert('Enter the 6-digit code.');
      return;
    }
    const id = ident();
    if (!id) return;
    setBusy(true);
    try {
      const res = await authApi.studentLogin({ ...id, loginType: 2, otp: otp.join('') });
      const { message, data } = res;
      if (data?.next === 'password_setup' || data?.otp_valid) {
        setStep(3);
        return;
      }
      if (message === 'Multiple incorrect attempts') {
        setLockLeft(secondsUntilIST(data?.blocked_time ?? ''));
        setOtp(['', '', '', '', '', '']);
        return;
      }
      showAlert(message);
      setOtp(['', '', '', '', '', '']);
    } catch {
      showAlert('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const strength = (() => {
    let s = 0;
    if (np.length >= 8) s++;
    if (/[A-Z]/.test(np) && /[a-z]/.test(np)) s++;
    if (/\d/.test(np)) s++;
    if (/[^A-Za-z0-9]/.test(np)) s++;
    return s;
  })();
  const strengthColors = [ST.danger, ST.danger, ST.warning, TONE.solid, ST.success];
  const rules = [
    { ok: np.length >= 8, l: 'At least 8 characters' },
    { ok: /[A-Z]/.test(np) && /[a-z]/.test(np), l: 'Upper & lower case letters' },
    { ok: /\d/.test(np), l: 'At least one number' },
    { ok: /[^A-Za-z0-9]/.test(np), l: 'At least one symbol' },
  ];

  const submitNew = async (): Promise<void> => {
    if (busy) return;
    if (strength < 3) {
      showAlert('Please choose a stronger password.');
      return;
    }
    if (np !== np2) {
      showAlert('Passwords do not match.');
      return;
    }
    const id = ident();
    if (!id) return;
    setBusy(true);
    try {
      const res = await authApi.resetPassword({ ...id, password: np });
      const { message, data } = res;
      if (data?.next === 'dashboard' && data.token) {
        await establish({
          token: data.token,
          csrfToken: data.csrf_token,
          profile: {
            user_id: data.user_id ?? 0,
            name: data.name ?? '',
            roll_number: data.roll_number ?? id.userName,
          },
        });
        onDone();
        return;
      }
      // Server asks the user to re-login with the new password (security). No
      // session is established — bounce back to the password sign-in screen, where
      // an inline success banner is shown (not a toast).
      if (data?.next === 'login') {
        (onRelogin ?? onDone)(
          id,
          message || 'Password updated. Please sign in with your new password.',
        );
        return;
      }
      showAlert(message);
    } catch {
      showAlert('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const STEPS = isSet ? ['Verify', 'New password'] : ['Identify', 'Verify', 'New password'];
  const curIndex = isSet ? step - 2 : step - 1;

  return (
    <View>
      <Touchable accessibilityLabel="Back to sign in" onPress={onBack} style={styles.backLink}>
        <Icon.chevronLeft size={15} color={T.muted} />
        <Text style={styles.backText}>Back to sign in</Text>
      </Touchable>
      <Text style={styles.h2}>{isSet ? 'Set password' : 'Reset password'}</Text>
      <Text style={styles.sub}>
        {isSet
          ? 'Verify the code we sent, then set your password.'
          : "We'll verify it's you, then let you set a new password."}
      </Text>

      {/* Stepper */}
      <View style={styles.stepper}>
        {STEPS.map((s, i) => {
          const done = curIndex > i;
          const cur = curIndex === i;
          return (
            <View key={s} style={styles.stepItemWrap}>
              <View style={styles.stepItem}>
                <View
                  style={[
                    styles.stepDot,
                    { backgroundColor: done ? ST.success : cur ? TONE.solid : T.surfaceAlt },
                  ]}
                >
                  {done ? (
                    <Icon.check size={12} color="#fff" />
                  ) : (
                    <Text style={[styles.stepNum, { color: cur ? '#fff' : T.mutedSoft }]}>
                      {i + 1}
                    </Text>
                  )}
                </View>
                <Text style={[styles.stepLabel, { color: cur ? T.ink : T.mutedSoft }]}>{s}</Text>
              </View>
              {i < STEPS.length - 1 ? (
                <View style={[styles.stepBar, { backgroundColor: done ? ST.success : T.line }]} />
              ) : null}
            </View>
          );
        })}
      </View>

      {step === 1 ? (
        <View style={styles.form}>
          <Field label="Roll number">
            <TextField
              value={roll}
              onChangeText={(v) => setRoll(v.toUpperCase())}
              autoCapitalize="characters"
              placeholder="e.g. 21CSE042"
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
            />
          </Field>
          <Field label="Send verification code to">
            <View style={styles.channelRow}>
              {[
                { k: 'sms' as const, l: 'Registered mobile', I: Icon.phone },
                { k: 'email' as const, l: 'Registered email', I: Icon.mail },
              ].map((o) => {
                const on = channel === o.k;
                return (
                  <Touchable
                    key={o.k}
                    accessibilityLabel={o.l}
                    onPress={() => setChannel(o.k)}
                    style={[
                      styles.channelBtn,
                      {
                        borderColor: on ? TONE.solid : T.line,
                        backgroundColor: on ? TONE.soft : T.surface,
                      },
                    ]}
                  >
                    <o.I size={15} color={on ? TONE.solid : T.muted} />
                    <Text style={[styles.channelText, { color: on ? TONE.ink : T.ink }]}>
                      {o.l}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
          </Field>
          <PrimaryButton
            label={busy ? 'Sending…' : 'Send verification code'}
            loading={busy}
            onPress={sendCode}
          />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.form}>
          <Text style={styles.bodyMuted}>Enter the 6-digit code we sent you.</Text>
          <OtpRow value={otp} onChange={setOtp} refs={otpRefs} />
          <View style={styles.otpMeta}>
            <Text style={styles.metaText}>
              {otpLeft > 0 ? `Resend code in ${otpLeft}s` : 'Didn’t get the code?'}
            </Text>
            {otpLeft > 0 ? null : (
              <Touchable accessibilityLabel="Resend code" disabled={resends >= 3} onPress={resend}>
                <Text style={[styles.linkText, { color: resends >= 3 ? T.mutedSoft : TONE.ink }]}>
                  Resend code
                </Text>
              </Touchable>
            )}
          </View>
          {lockLeft > 0 ? (
            <View style={{ marginBottom: 2 }}>
              <AlertRow kind="danger">Locked — try again in {fmt(lockLeft)}</AlertRow>
            </View>
          ) : null}
          <PrimaryButton
            label={busy ? 'Verifying…' : 'Verify'}
            loading={busy}
            disabled={lockLeft > 0}
            onPress={verify}
          />
        </View>
      ) : null}

      {step === 3 ? (
        <View style={styles.form}>
          <Field label="New password">
            <View>
              <TextField
                value={np}
                onChangeText={setNp}
                secureTextEntry={!showNp}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Create a new password"
                style={{ paddingRight: 44 }}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => np2Ref.current?.focus()}
              />
              <Touchable
                accessibilityLabel={showNp ? 'Hide password' : 'Show password'}
                onPress={() => setShowNp((v) => !v)}
                style={styles.eyeBtn}
              >
                {showNp ? (
                  <Icon.eyeOff size={16} color={T.muted} />
                ) : (
                  <Icon.eye size={16} color={T.muted} />
                )}
              </Touchable>
            </View>
            {np ? (
              <View style={{ marginTop: 9 }}>
                <View style={styles.barsRow}>
                  {[0, 1, 2, 3].map((i) => (
                    <View
                      key={i}
                      style={[
                        styles.bar,
                        { backgroundColor: i < strength ? strengthColors[strength] : T.line },
                      ]}
                    />
                  ))}
                </View>
                <View style={styles.rulesWrap}>
                  {rules.map((r) => (
                    <View key={r.l} style={styles.ruleItem}>
                      <View
                        style={[
                          styles.ruleDot,
                          { backgroundColor: r.ok ? ST.success : T.surfaceAlt },
                        ]}
                      >
                        {r.ok ? <Icon.check size={9} color="#fff" /> : null}
                      </View>
                      <Text style={[styles.ruleText, { color: r.ok ? ST.success : T.mutedSoft }]}>
                        {r.l}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </Field>
          <Field label="Confirm new password">
            <TextField
              ref={np2Ref}
              value={np2}
              onChangeText={setNp2}
              secureTextEntry={!showNp}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Re-enter the new password"
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
            />
            {np2 && np !== np2 ? (
              <Text style={styles.mismatch}>Passwords don&apos;t match yet.</Text>
            ) : null}
          </Field>
          <PrimaryButton
            label={busy ? 'Saving…' : isSet ? 'Set password' : 'Update password'}
            loading={busy}
            onPress={submitNew}
          />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  h2: { fontFamily: FONTS.serif, fontSize: 26, color: T.ink, marginBottom: 4 },
  sub: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, marginBottom: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 20 },
  stepItemWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: { fontFamily: FONTS.monoBold, fontSize: 11 },
  stepLabel: { fontFamily: FONTS.sansMedium, fontSize: 11 },
  stepBar: { flex: 1, height: 1.5, marginLeft: 6 },
  form: { gap: 13 },
  channelRow: { flexDirection: 'row', gap: 8 },
  channelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  channelText: { fontFamily: FONTS.sansMedium, fontSize: 12.5 },
  bodyMuted: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, lineHeight: 20 },
  otpMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft },
  linkText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  eyeBtn: {
    position: 'absolute',
    right: 6,
    top: 5,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barsRow: { flexDirection: 'row', gap: 5, marginBottom: 7 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  rulesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, columnGap: 12 },
  ruleItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ruleDot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: { fontFamily: FONTS.sans, fontSize: 11 },
  mismatch: { fontFamily: FONTS.sans, fontSize: 11, color: ST.danger, marginTop: 5 },
});
