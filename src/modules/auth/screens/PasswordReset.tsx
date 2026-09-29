// Password reset / set flow, wired to the real API.
//   reset (forgot password): Identify → Verify → New password
//   set   (force change, next=password_setup): Verify → New password  (identity known)
// Flow: sendOtp(op_type=2) → studentLogin(login_type=2, otp) → resetPassword → session.
// Failures: "Multiple incorrect attempts" → inline lock timer; else "Alert" popup.
import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, type TextInput, View } from 'react-native';

import { isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import { stripHtml } from '../RichText';
import { isLockState, isRateLimitState, waitSeconds } from '../response';
import { OTP_EXPIRY_SECONDS, OTP_MAX_RESENDS, OTP_RESEND_SECONDS } from '../constants';
import { useCountdown } from '../hooks/useCountdown';
import { useEstablishSession } from '../hooks/useLogin';
import { authApi } from '../services/authApi';
import { FONTS, ST, T, TONE } from '../theme';
import type { OtpChannel, UserNameType } from '../types';
import { Field, FilteredField, OtpRow, PrimaryButton, SecureTextField, ShakeBanner } from './parts';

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
  // Timers as absolute deadlines (epoch ms) so they survive app backgrounding.
  const [otpResendUntil, setOtpResendUntil] = useState<number | null>(null);
  const [otpExpiryUntil, setOtpExpiryUntil] = useState<number | null>(null);
  // sendOtp rate-limit ("wait Ns before requesting another OTP") — auto-dismisses.
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [resends, setResends] = useState(0);
  const [np, setNp] = useState('');
  const [np2, setNp2] = useState('');
  const [showNp, setShowNp] = useState(false);
  const [showNp2, setShowNp2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  // TRUE for a timer-less lock (state:'locked' with no retry_after/blocked_time — a permanent
  // "contact support" block). The banner then shows the message with no countdown.
  const [permanentLock, setPermanentLock] = useState(false);
  // Server `message` captured when a lock/cooldown is applied — the banner shows THIS
  // (message-driven) with the live timer appended, not a hardcoded string.
  const [lockMsg, setLockMsg] = useState('');
  const [rateMsg, setRateMsg] = useState('');
  // Inline error banner (shared spot with the lock timer) — keeps the whole auth
  // flow on one theme instead of native alert popups.
  const [error, setError] = useState('');
  const [shakeNonce, setShakeNonce] = useState(0);
  const otpRefs = useRef<(TextInput | null)[]>([]);
  const np2Ref = useRef<TextInput | null>(null);
  const autoSent = useRef(false);

  const otpLeft = useCountdown(otpResendUntil);
  const otpExpiry = useCountdown(otpExpiryUntil);
  const lockLeft = useCountdown(lockUntil);
  const rateLeft = useCountdown(rateLimitUntil);

  // Locked = an active countdown OR a timer-less permanent lock.
  const locked = lockLeft > 0 || permanentLock;
  const rateLimited = rateLeft > 0;
  // Resend stays available once the code has EXPIRED so the user can get a fresh
  // one; the per-session cap only limits resends while a code is still valid. A lock
  // timer ("try again in M:SS") blocks resend entirely.
  const resendDisabled = locked || rateLimited || (resends >= OTP_MAX_RESENDS && otpExpiry > 0);
  // Same shake-on-repeat guard as the sign-in screen: a banner already on screen
  // means the next error/lock is a REPEAT and should shake (even if identical).
  const bannerShown = (): boolean => error !== '' || locked || rateLimited;
  const bumpShake = (): void => setShakeNonce((n) => n + 1);
  const showError = (msg: string): void => {
    if (bannerShown()) bumpShake();
    setError(msg);
  };
  const applyLock = (seconds: number, message: string): void => {
    if (bannerShown()) bumpShake();
    setLockMsg(message);
    setLockUntil(seconds > 0 ? Date.now() + seconds * 1000 : null);
    // No timer (state:'locked' with no retry_after/blocked_time) → permanent lock: show the
    // message persistently with no countdown, instead of silently dropping it.
    setPermanentLock(seconds <= 0);
    setError(''); // lock banner has display priority
  };
  /** Rate-limited sendOtp → a self-counting "wait Ns" banner (server message + timer). */
  const applyRateLimit = (seconds: number, message: string): void => {
    if (bannerShown()) bumpShake();
    setError('');
    setRateMsg(message);
    setRateLimitUntil(seconds > 0 ? Date.now() + seconds * 1000 : null);
  };

  const ident = (): Identifier | null => {
    if (isSet && identifier) return identifier;
    if (!roll.trim()) {
      showError('Enter your roll number to continue.');
      return null;
    }
    return { userName: roll.trim(), userNameType: 'roll_number' };
  };

  const requestCode = async (id: Identifier, deviceType: string): Promise<void> => {
    setBusy(true);
    try {
      const res = await authApi.sendOtp({ ...id, opType: 2, deviceType });
      // A blocked response → inline lock timer (checked FIRST: a lock also carries
      // retry_after, so a retry_after-first check would misread it as a cooldown).
      if (isLockState(res.data?.state)) {
        applyLock(waitSeconds(res.data), res.message);
        return;
      }
      // Rate-limited (state 'rate_limited', or a legacy retry_after) → live "wait Ns" banner.
      if (isRateLimitState(res.data)) {
        applyRateLimit(waitSeconds(res.data), res.message);
        return;
      }
      if (res.data?.next === 'otp_verification' || res.data?.next === 'otp_verify') {
        setError('');
        setOtp(['', '', '', '', '', '']);
        setOtpResendUntil(Date.now() + OTP_RESEND_SECONDS * 1000);
        setOtpExpiryUntil(Date.now() + OTP_EXPIRY_SECONDS * 1000);
        setResends((r) => r + 1);
        setStep(2);
        showToast(stripHtml(res.message) || 'OTP sent'); // toast = plain text (no HTML)
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
      } else {
        showError(res.message);
      }
    } catch (e) {
      if (isOfflineError(e)) return; // the api layer already showed the offline alert
      showError('Something went wrong. Please try again.');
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
    if (busy || rateLimited) return;
    const id = ident();
    if (id) void requestCode(id, channel === 'sms' ? 'mobile' : 'email');
  };

  const resend = (): void => {
    if (busy || rateLimited || locked) return;
    // Cap only applies while the current code is still valid; once expired the user
    // must be able to request a fresh one.
    if (resends >= OTP_MAX_RESENDS && otpExpiry > 0) {
      showError('Resend limit reached. Please try again later.');
      return;
    }
    const id = ident();
    if (id) void requestCode(id, isSet ? '' : channel === 'sms' ? 'mobile' : 'email');
  };

  const verify = async (): Promise<void> => {
    if (busy || lockLeft > 0) return;
    if (otp.join('').length < 6) {
      showError('Enter the 6-digit code.');
      return;
    }
    if (otpExpiry <= 0) {
      showError('This code has expired. Please request a new one.');
      return;
    }
    const id = ident();
    if (!id) return;
    setBusy(true);
    try {
      const res = await authApi.studentLogin({ ...id, loginType: 2, otp: otp.join('') });
      const { message, data } = res;
      if (data?.next === 'password_setup' || data?.otp_valid) {
        setError('');
        setStep(3);
        return;
      }
      if (isLockState(data?.state)) {
        applyLock(waitSeconds(data), message);
        return;
      }
      // Keep the entered code on screen after an error so the user can fix a digit
      // instead of re-typing all six.
      showError(message);
    } catch (e) {
      if (isOfflineError(e)) return; // the api layer already showed the offline alert
      showError('Something went wrong. Please try again.');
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
    { ok: np.length >= 8, l: 'Between 8 and 20 characters' },
    { ok: /[A-Z]/.test(np) && /[a-z]/.test(np), l: 'Upper & lower case letters' },
    { ok: /\d/.test(np), l: 'At least one number' },
    { ok: /[^A-Za-z0-9]/.test(np), l: 'At least one symbol' },
  ];
  // Submit only when ALL 4 rules pass AND the confirm matches (strength === 4 implies np is
  // non-empty, so np === np2 also guarantees the confirm field is filled).
  const canSubmit = strength === 4 && np === np2;

  const submitNew = async (): Promise<void> => {
    if (busy) return;
    if (strength < 4) {
      showError('Please choose a stronger password.');
      return;
    }
    if (np !== np2) {
      showError('Passwords do not match.');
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
      showError(message);
    } catch (e) {
      if (isOfflineError(e)) return; // the api layer already showed the offline alert
      showError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const STEPS = isSet ? ['Verify', 'New password'] : ['Identify', 'Verify', 'New password'];
  const curIndex = isSet ? step - 2 : step - 1;

  return (
    <View>
      <Touchable
        accessibilityLabel="Back to sign in"
        disabled={locked}
        onPress={onBack}
        hitSlop={12}
        style={[styles.backLink, locked ? { opacity: 0.4 } : null]}
      >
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

      {/* Lock / rate-limit / error banner — one spot, shared across steps (1:1 with
          the prototype: after the stepper, before the step content). */}
      {locked || rateLimited || error ? (
        <View style={{ marginBottom: 14 }}>
          {/* Message-driven: server text (lockMsg / rateMsg, may contain HTML) with the
              live countdown appended inline (timer wrapped in <b>). A plain `error`
              string passes through AuthRichText's <Text> fast path. */}
          <ShakeBanner
            nonce={shakeNonce}
            kind={locked ? 'lock' : 'error'}
            message={
              locked
                ? lockLeft > 0
                  ? `${lockMsg || 'Sign-in temporarily blocked.'} — try again in <b>${fmt(lockLeft)}</b>`
                  : lockMsg || 'Your account has been blocked.' // permanent lock: no countdown
                : rateLimited
                  ? `${rateMsg || 'Please wait before requesting another OTP.'} — try again in <b>${rateLeft}s</b>`
                  : error
            }
          />
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.form}>
          <Field label="Roll number">
            <FilteredField
              value={roll}
              transform={(v) => v.toUpperCase().replace(/\s/g, '')}
              onChangeText={setRoll}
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
            disabled={rateLimited}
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
              {otpExpiry > 0 ? (
                <>
                  Expires in{' '}
                  <Text style={[styles.metaMono, { color: otpExpiry <= 20 ? ST.danger : T.muted }]}>
                    {fmt(otpExpiry)}
                  </Text>
                </>
              ) : (
                <Text style={{ color: ST.danger }}>Code expired</Text>
              )}
            </Text>
            {otpLeft > 0 ? (
              <Text style={styles.metaText}>Resend in {otpLeft}s</Text>
            ) : (
              <Touchable
                accessibilityLabel="Resend code"
                disabled={resendDisabled}
                onPress={resend}
              >
                <Text style={[styles.linkText, { color: resendDisabled ? T.mutedSoft : TONE.ink }]}>
                  Resend code
                </Text>
              </Touchable>
            )}
          </View>
          <PrimaryButton
            label={busy ? 'Verifying…' : 'Verify'}
            loading={busy}
            // Disable on lock OR once the code has expired — no point hitting verify.
            disabled={lockLeft > 0 || otpExpiry <= 0}
            onPress={verify}
          />
        </View>
      ) : null}

      {step === 3 ? (
        <View style={styles.form}>
          <Field label="New password">
            <View>
              <SecureTextField
                value={np}
                onChangeText={setNp}
                secureTextEntry={!showNp}
                placeholder="Create a new password"
                style={{ paddingRight: 44 }}
                // Backend caps the password at 20 chars — hard-limit the input so it can't be
                // exceeded (avoids the "Length should not be greater than 20" server error).
                maxLength={20}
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
            <View>
              <SecureTextField
                ref={np2Ref}
                value={np2}
                onChangeText={setNp2}
                secureTextEntry={!showNp2}
                placeholder="Re-enter the new password"
                style={{ paddingRight: 44 }}
                maxLength={20} // match the new-password field (backend max 20)
                returnKeyType="done"
                onSubmitEditing={() => Keyboard.dismiss()}
              />
              <Touchable
                accessibilityLabel={showNp2 ? 'Hide password' : 'Show password'}
                onPress={() => setShowNp2((v) => !v)}
                style={styles.eyeBtn}
              >
                {showNp2 ? (
                  <Icon.eyeOff size={16} color={T.muted} />
                ) : (
                  <Icon.eye size={16} color={T.muted} />
                )}
              </Touchable>
            </View>
            {np2 && np !== np2 ? (
              <Text style={styles.mismatch}>Passwords don&apos;t match yet.</Text>
            ) : null}
          </Field>
          <PrimaryButton
            label={busy ? 'Saving…' : isSet ? 'Set password' : 'Update password'}
            loading={busy}
            disabled={busy || !canSubmit}
            onPress={submitNew}
          />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // alignSelf:'flex-start' keeps the tap target to the icon + text (not the full row).
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginBottom: 14,
  },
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
  metaMono: { fontFamily: FONTS.monoBold, fontSize: 12 },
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
