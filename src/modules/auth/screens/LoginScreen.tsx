// Student login — wired to the real Student Auth API.
//   Password → studentLogin(login_type=1, password)
//   OTP      → sendOtp(op_type=1) → studentLogin(login_type=1, otp)
//   Forgot   → PasswordReset (variant="reset")  ·  next=password_setup → variant="set"
//   SSO      → fake login (no backend)
// Failures: "Multiple incorrect attempts" → inline lock countdown above the button
// (button disabled until it ends); everything else → "Alert" popup with the server
// message. The hero has NO back button (shifted up); name/logo/domain from the brand.
import { useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, type TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { datadog } from '@core/datadog';
import { appConfig } from '@core/config/appConfig';
import { AI_BRAND, AI_ENABLED, BRAND_LETTER, BRAND_NAME } from '@core/config/brandStrings';
import { env } from '@core/config/env';
import { ensureOnline, showAlert, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { stripHtml } from '../RichText';
import { isLockState, isRateLimitState, waitSeconds } from '../response';
import { OTP_EXPIRY_SECONDS, OTP_MAX_RESENDS, OTP_RESEND_SECONDS } from '../constants';
import { useCountdown } from '../hooks/useCountdown';
import { useKeyboardAwareScroll } from '../hooks/useKeyboardAwareScroll';
import { useEstablishSession, useFakeLogin } from '../hooks/useLogin';
import { authApi } from '../services/authApi';
import { FONTS, ST, T, TONE, inkOn } from '../theme';
import type { AuthEnvelope, OtpChannel, UserNameType } from '../types';
import {
  AlertRow,
  AutoScrollProvider,
  Field,
  FilteredField,
  HeroBg,
  OtpRow,
  PrimaryButton,
  SecureTextField,
  ShakeBanner,
} from './parts';
import { PasswordReset } from './PasswordReset';

// Captcha is kept in the UI but dormant (no API for it). Flip to true to surface it.
const SHOW_CAPTCHA = false;
// College SSO button + "Trust this device" checkbox are HIDDEN for now (kept in the UI for
// future re-enable — flip the relevant flag to true). SSO also has no backend yet.
const SHOW_SSO = false;
const SHOW_TRUST_DEVICE = false;

const fmt = (s: number): string =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const maskEmail = (e: string): string => {
  const parts = e.split('@');
  const u = parts[0] ?? '';
  const d = parts[1];
  if (!d) return e;
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`;
};

type Mode = 'password' | 'otp' | 'sso';
type ResetCtx = {
  variant: 'set' | 'reset';
  userName?: string;
  userNameType?: UserNameType;
  // True when the OTP was already verified (e.g. password_setup arrived right
  // after an OTP login) — the SET flow then opens directly at "New password".
  preVerified?: boolean;
};

export const LoginScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  // Keeps the focused field above the keyboard (first focus AND re-focus), iOS + Android.
  // See useKeyboardAwareScroll for the why; reused by every auth screen via these refs +
  // the AutoScrollProvider below.
  const { scrollRef, contentRef, onFieldFocus } = useKeyboardAwareScroll();
  const establish = useEstablishSession();
  const fakeLogin = useFakeLogin();

  const brand = env.flavor.login;
  // Brand lockup is data-driven (@core/config/brandStrings): the ".ai" suffix shows
  // only when the brand opted in via its display name (AI_ENABLED).

  const [mode, setMode] = useState<Mode>('password');
  const [resetCtx, setResetCtx] = useState<ResetCtx | null>(null);
  // One-time success banner on the password sign-in screen (e.g. after a password
  // reset where the server asked the user to re-login).
  const [notice, setNotice] = useState<string | null>(null);
  const [roll, setRoll] = useState('');
  const [pwd, setPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [captchaOk, setCaptchaOk] = useState(false); // UI only (dormant)
  const [remember, setRemember] = useState(false); // UI only (Trust this device — hidden)
  // Timers are stored as absolute deadlines (epoch ms) and the live seconds are
  // derived from the clock — so they survive app backgrounding / device lock.
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  // TRUE for a lock with NO timer (state:'locked' with no retry_after/blocked_time — a
  // permanent "contact support" block). The banner then shows the message with no countdown.
  const [permanentLock, setPermanentLock] = useState(false);
  // Server `message` captured when the lock/cooldown is applied — the banner shows THIS
  // (message-driven) with the live timer appended, not a hardcoded string.
  const [lockMsg, setLockMsg] = useState('');
  const [rateMsg, setRateMsg] = useState('');
  const [busy, setBusy] = useState(false);
  // Inline error banner (validation + server errors). Lock shares the same spot.
  const [error, setError] = useState('');
  // Flips TRUE only when the user edits an identity VALUE (mobile / email) after a
  // lock — re-enables the action. NOT set by "Change", channel toggle, or mode switch.
  const [dirtySinceLock, setDirtySinceLock] = useState(false);
  // Bumping this (not the message text) re-fires the banner shake, so an identical
  // repeated error/lock still animates.
  const [shakeNonce, setShakeNonce] = useState(0);
  const [mobile, setMobile] = useState('');
  const [otpChannel, setOtpChannel] = useState<OtpChannel>('sms');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpResendUntil, setOtpResendUntil] = useState<number | null>(null);
  const [otpExpiryUntil, setOtpExpiryUntil] = useState<number | null>(null);
  // sendOtp rate-limit ("Please wait Ns before requesting another OTP") — the inline
  // error counts down and auto-dismisses when it elapses.
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [resends, setResends] = useState(0);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const otpRefs = useRef<(TextInput | null)[]>([]);
  const pwdRef = useRef<TextInput | null>(null);

  const lockLeft = useCountdown(lockUntil);
  const otpLeft = useCountdown(otpResendUntil); // resend cooldown
  const otpExpiry = useCountdown(otpExpiryUntil); // code validity countdown
  const rateLeft = useCountdown(rateLimitUntil); // sendOtp rate-limit countdown

  // Locked = an active countdown OR a timer-less permanent lock.
  const locked = lockLeft > 0 || permanentLock;
  const rateLimited = rateLeft > 0;
  // Resend stays available once the code has EXPIRED (the user needs a fresh code);
  // the per-session cap only limits impatient resends while a code is still valid.
  // The server's `rate_limited` response is the real abuse guard. A lock timer
  // ("try again in M:SS") blocks resend entirely.
  const resendDisabled = locked || rateLimited || (resends >= OTP_MAX_RESENDS && otpExpiry > 0);
  // Single derived flag for every primary action; a fresh identity edit (dirty)
  // bypasses a stale lock so the user can retry on a different mobile/email.
  const actionDisabled = busy || (locked && !dirtySinceLock);
  // Read from the CURRENT render — what the user saw when they tapped. A banner
  // already on screen → the next error/lock is a REPEAT and should shake.
  const bannerShown = (): boolean => error !== '' || locked || rateLimited;
  const bumpShake = (): void => setShakeNonce((n) => n + 1);
  /** Set an error into the banner; shake if a banner was already showing. */
  const showError = (msg: string): void => {
    if (bannerShown()) bumpShake();
    setError(msg);
  };
  /** Rate-limited sendOtp → a self-counting "wait Ns" banner (server message + timer). */
  const applyRateLimit = (seconds: number, message: string): void => {
    if (bannerShown()) bumpShake();
    setError(''); // the rate-limit banner shows rateMsg + the live countdown
    setRateMsg(message);
    setRateLimitUntil(seconds > 0 ? Date.now() + seconds * 1000 : null);
  };
  /** Start/refresh the lock countdown; shake on a repeat, then re-disable. */
  const applyLock = (seconds: number, message: string): void => {
    if (bannerShown()) bumpShake();
    setLockMsg(message);
    setLockUntil(seconds > 0 ? Date.now() + seconds * 1000 : null);
    // No timer (e.g. state:'locked' with no retry_after/blocked_time) → a permanent lock:
    // show the message persistently with no countdown, instead of silently dropping it.
    setPermanentLock(seconds <= 0);
    setError(''); // lock banner has display priority; drop any stale error
    setDirtySinceLock(false);
  };
  /**
   * A NON-blocked server response proves this identity isn't locked right now, so
   * drop any stale client lock (e.g. a timer carried over from a previously-blocked
   * identity) — otherwise the lock banner keeps display priority and hides the real
   * result (e.g. "Invalid Credentials"). Call only after a real server reply.
   */
  const clearStaleLock = (): void => {
    setLockUntil(null);
    setPermanentLock(false);
    setDirtySinceLock(false);
  };
  /** Switch sign-in mode and reset the lock-edit guard (avoids cross-mode leak). */
  const switchMode = (m: Mode): void => {
    setMode(m);
    setError('');
    setDirtySinceLock(false);
    setRateLimitUntil(null); // a sendOtp wait timer is meaningless on another mode
  };
  const otpDest = (): string =>
    otpChannel === 'sms'
      ? mobile.length >= 10
        ? `+91 ${mobile.slice(0, 2)}xxxx${mobile.slice(-4)}`
        : mobile
      : maskEmail(otpEmail);

  const openWeb = (title: string, url: string): void => {
    // Opening the WebView needs the internet — block + alert when offline.
    if (!ensureOnline()) return;
    const root = navigation.getParent() as
      | { navigate: (name: string, params: { title: string; url: string }) => void }
      | undefined;
    root?.navigate('WebView', { title, url });
  };

  /** Interpret a studentLogin(login_type=1) response and route accordingly. */
  const handleLoginResult = async (
    res: AuthEnvelope,
    ctx: { userName: string; userNameType: UserNameType },
    opts?: { otpVerified?: boolean },
  ): Promise<void> => {
    const { message, data } = res;
    // Any non-lock reply means this identity isn't blocked now → clear a stale timer
    // so the real outcome shows (the lock branch below re-applies a fresh lock).
    if (!isLockState(data?.state)) clearStaleLock();
    if (data?.next === 'dashboard' && data.token) {
      await establish({
        token: data.token,
        csrfToken: data.csrf_token,
        profile: {
          user_id: data.user_id ?? 0,
          name: data.name ?? '',
          roll_number: data.roll_number ?? ctx.userName,
        },
      });
      return;
    }
    if (data?.next === 'password_setup') {
      // Open the SET-password flow. If we got here straight after an OTP login,
      // the OTP is already verified → open directly at "New password" (skip the
      // OTP step). Otherwise (e.g. via password login) the SET flow re-verifies.
      setResetCtx({
        variant: 'set',
        userName: ctx.userName,
        userNameType: ctx.userNameType,
        preVerified: opts?.otpVerified === true,
      });
      return;
    }
    if (data?.next === 'send_otp' || message === 'New users must log in using OTP only.') {
      // New user must use OTP first → switch to the OTP sign-in mode. The global alert
      // popup (DialogHost) renders plain text only → strip any HTML from the message.
      showAlert(stripHtml(message), () => {
        setMode('otp');
        setOtpSent(false);
      });
      return;
    }
    if (isLockState(data?.state)) {
      applyLock(waitSeconds(data), message);
      return; // inline timer; no popup
    }
    // Login Failed / Invalid User Credentials / Contact Customer Support / Missing Details / …
    showError(message);
  };

  const submitPassword = async (): Promise<void> => {
    if (actionDisabled) return;
    const noRoll = !roll.trim();
    const noPwd = !pwd;
    if (noRoll || noPwd) {
      showError(
        noRoll && noPwd
          ? 'Enter your roll number and password.'
          : noRoll
            ? 'Enter your roll number.'
            : 'Enter your password.',
      );
      return;
    }
    setNotice(null); // clear the post-reset banner once the user signs in
    setBusy(true);
    try {
      const res = await authApi.studentLogin({
        userName: roll.trim(),
        userNameType: 'roll_number',
        loginType: 1,
        password: pwd,
      });
      await handleLoginResult(res, { userName: roll.trim(), userNameType: 'roll_number' });
    } catch (e) {
      if (isOfflineError(e)) return; // the api layer already showed the offline alert
      // Datadog custom action — support/debug signal for login failures (offline excluded above).
      datadog.rum.addAction('auth.login_failed', {
        method: 'password',
        reason: e instanceof ApiError ? e.kind : String(e),
      });
      showError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  /** Resolve the OTP identifier + type from the mobile/email field. */
  const otpIdentifier = (): { userName: string; userNameType: UserNameType } | null => {
    if (otpChannel === 'sms') {
      if (!/^\d{10}$/.test(mobile)) {
        showError('Enter a valid 10-digit mobile number.');
        return null;
      }
      return { userName: mobile, userNameType: 'mobile_number' };
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(otpEmail)) {
      showError('Enter a valid email address.');
      return null;
    }
    return { userName: otpEmail.trim(), userNameType: 'email' };
  };

  const sendOtp = async (): Promise<void> => {
    if (actionDisabled || rateLimited) return;
    const id = otpIdentifier();
    if (!id) return;
    setBusy(true);
    try {
      const res = await authApi.sendOtp({
        ...id,
        opType: 1,
        deviceType: otpChannel === 'sms' ? 'mobile' : 'email',
      });
      // A blocked response goes through the SAME lock path as login/verify — checked
      // FIRST because a lock ALSO carries retry_after, so a retry_after-first check
      // would misread the hard lock as a short cooldown.
      if (isLockState(res.data?.state)) {
        applyLock(waitSeconds(res.data), res.message);
        return;
      }
      // Rate-limited (state 'rate_limited', or a legacy retry_after with no state) →
      // the live "wait Ns" countdown (server message + timer), then stop (no resend yet).
      if (isRateLimitState(res.data)) {
        applyRateLimit(waitSeconds(res.data), res.message);
        return;
      }
      // The server answered WITHOUT blocking → this identity isn't locked; drop any
      // stale timer so the real outcome (success OR error) replaces it.
      clearStaleLock();
      // Server signals success via data.next (e.g. 'otp_verification'); accept the
      // short form too. On success: toast + move to the OTP entry screen (no popup).
      if (res.data?.next === 'otp_verification' || res.data?.next === 'otp_verify') {
        setError('');
        setOtpSent(true);
        setOtp(['', '', '', '', '', '']);
        setOtpResendUntil(Date.now() + OTP_RESEND_SECONDS * 1000);
        setOtpExpiryUntil(Date.now() + OTP_EXPIRY_SECONDS * 1000);
        setResends((r) => r + 1);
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

  const verifyOtp = async (): Promise<void> => {
    if (actionDisabled) return;
    if (otp.join('').length < 6) {
      showError('Enter the 6-digit code.');
      return;
    }
    if (otpExpiry <= 0) {
      showError('This code has expired. Please request a new one.');
      return;
    }
    const id = otpIdentifier();
    if (!id) return;
    setBusy(true);
    try {
      const res = await authApi.studentLogin({ ...id, loginType: 1, otp: otp.join('') });
      // OTP just verified here → if the server asks for password_setup, open it
      // directly at the New-password step (no second OTP round-trip).
      await handleLoginResult(res, id, { otpVerified: true });
      // Keep the entered code on screen after an error so the user can fix a digit
      // instead of re-typing all six.
    } catch (e) {
      if (isOfflineError(e)) return; // the api layer already showed the offline alert
      // Datadog custom action — support/debug signal for login failures (offline excluded above).
      datadog.rum.addAction('auth.login_failed', {
        method: 'otp',
        reason: e instanceof ApiError ? e.kind : String(e),
      });
      showError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const SSO = [
    { id: 'google', label: 'Continue with Google', I: Icon.mail },
    { id: 'microsoft', label: 'Continue with Microsoft', I: Icon.grid },
    { id: 'saml', label: 'College SSO (SAML)', I: Icon.shield },
  ];

  // One banner spot for lock + rate-limit + error (priority: lock > rate-limit >
  // error). ShakeBanner re-fires on every shakeNonce bump; the rate-limit text
  // counts down each second and the banner auto-clears when it hits 0.
  // The lock / cooldown banners are message-driven: the server text (captured into
  // lockMsg / rateMsg, may contain HTML) with the live countdown appended inline. The
  // timer is wrapped in <b> so AuthRichText renders it emphasised. A plain `error`
  // string passes straight through (AuthRichText's <Text> fast path).
  const bannerNode =
    locked || rateLimited || error ? (
      <View style={{ marginBottom: 14 }}>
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
    ) : null;

  return (
    <KeyboardAwareScrollView
      ref={scrollRef}
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      bottomOffset={90}
    >
      <AutoScrollProvider value={onFieldFocus}>
        <View ref={contentRef}>
          {/* Hero — no back button, shifted up */}
          <View
            style={[styles.hero, { paddingTop: insets.top + 18 }]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
            }}
          >
            <HeroBg width={heroSize.w} height={heroSize.h} />
            <View style={styles.heroTopRow}>
              <View style={styles.logoBox}>
                <Text style={styles.logoLetter}>{BRAND_LETTER}</Text>
              </View>
              <View>
                <Text style={styles.appName}>
                  {/* AI brands: UPPERCASE base + ".ai" (EDWISELY.ai). Plain brands: natural name (Rmk). */}
                  {AI_ENABLED ? AI_BRAND : BRAND_NAME}
                  {AI_ENABLED ? <Text style={styles.appNameSuffix}>.ai</Text> : null}
                </Text>
                <Text style={styles.poweredBy}>Powered by Edwisely</Text>
              </View>
            </View>
            <View style={styles.tagBadge}>
              <View style={styles.tagDot} />
              <Text style={styles.tagText}>INTELLIGENT LEARNING INFRASTRUCTURE</Text>
            </View>
            <Text style={styles.heroTitle}>Learning that understands you.</Text>
            <Text style={styles.heroSub}>
              A complete picture of you — knowledge, skills, personality, aptitude and career, in
              one place.
            </Text>
          </View>

          {/* Form section */}
          <View style={styles.section}>
            <View style={styles.secureBadge}>
              <Icon.shield size={12} color={ST.success} />
              <Text style={styles.secureText}>Secure sign-in · {brand.domain}</Text>
            </View>

            {resetCtx ? (
              <PasswordReset
                variant={resetCtx.variant}
                preVerified={resetCtx.preVerified}
                identifier={
                  resetCtx.userName && resetCtx.userNameType
                    ? { userName: resetCtx.userName, userNameType: resetCtx.userNameType }
                    : undefined
                }
                onBack={() => setResetCtx(null)}
                onDone={() => setResetCtx(null)}
                onRelogin={(id, message) => {
                  // Re-login for security: land on the password sign-in screen with
                  // the roll prefilled + an inline success banner; the user signs in
                  // again with the new password.
                  setResetCtx(null);
                  setMode('password');
                  setOtpSent(false);
                  if (id?.userNameType === 'roll_number') setRoll(id.userName.toUpperCase());
                  setPwd('');
                  setNotice(message ?? 'Password updated. Please sign in with your new password.');
                }}
              />
            ) : (
              <>
                <Text style={styles.h2}>Sign in</Text>
                <Text style={styles.sub}>Welcome back. Choose how you&apos;d like to sign in.</Text>

                {notice && mode === 'password' ? (
                  <View style={{ marginTop: 14 }}>
                    <AlertRow kind="success" message={notice} />
                  </View>
                ) : null}

                {mode !== 'password' ? (
                  <Touchable
                    accessibilityLabel="Back to password sign-in"
                    disabled={locked}
                    onPress={() => switchMode('password')}
                    hitSlop={12}
                    style={[styles.backToPwd, locked ? { opacity: 0.4 } : null]}
                  >
                    <Icon.chevronLeft size={15} color={T.muted} />
                    <Text style={styles.backToPwdText}>Back to password sign-in</Text>
                  </Touchable>
                ) : null}

                {/* Lock / error banner — top of the form, shared across all modes (1:1
                with the prototype: after the back link, before the fields). */}
                {bannerNode}

                {mode === 'password' ? (
                  <View style={styles.form}>
                    <Field label="Roll number">
                      <FilteredField
                        value={roll}
                        transform={(v) => v.toUpperCase().replace(/\s/g, '')}
                        onChangeText={setRoll}
                        editable={!locked}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        // ⚠️ PLATFORM/Android: 'visible-password' turns OFF Gboard's composing +
                        // suggestion region entirely (like a secureTextEntry field does). That
                        // region is what desyncs against this field's uppercase `transform` +
                        // forced re-render and RE-INSERTS characters ("typing multiple chars" →
                        // "TEST" became "TTESTTEST"). autoCorrect:false alone doesn't remove the
                        // compose region on Gboard; visible-password does. (Also never set
                        // autoComplete:'username' here — it re-enables that mode.)
                        keyboardType={Platform.OS === 'android' ? 'visible-password' : 'default'}
                        placeholder="e.g. 21CSE042"
                        returnKeyType="next"
                        blurOnSubmit={false}
                        onSubmitEditing={() => pwdRef.current?.focus()}
                      />
                    </Field>
                    <Field
                      label="Password"
                      right={
                        <Touchable
                          accessibilityLabel="Forgot password"
                          disabled={locked}
                          onPress={() => setResetCtx({ variant: 'reset' })}
                          // Grow the tap area (invisible — no layout change) so the small text
                          // link is reliably clickable. QA hit misses on the bare-glyph area.
                          hitSlop={12}
                          style={locked ? { opacity: 0.4 } : null}
                        >
                          <Text style={styles.forgot}>Forgot password?</Text>
                        </Touchable>
                      }
                    >
                      <View>
                        <SecureTextField
                          ref={pwdRef}
                          value={pwd}
                          onChangeText={setPwd}
                          editable={!locked}
                          secureTextEntry={!showPwd}
                          placeholder="Your password"
                          style={{ paddingRight: 44 }}
                          returnKeyType="done"
                          onSubmitEditing={() => Keyboard.dismiss()}
                        />
                        <Touchable
                          accessibilityLabel={showPwd ? 'Hide password' : 'Show password'}
                          onPress={() => setShowPwd((v) => !v)}
                          style={styles.eyeBtn}
                        >
                          {showPwd ? (
                            <Icon.eyeOff size={16} color={T.muted} />
                          ) : (
                            <Icon.eye size={16} color={T.muted} />
                          )}
                        </Touchable>
                      </View>
                    </Field>
                    {SHOW_CAPTCHA ? (
                      <Touchable
                        accessibilityLabel="I am not a robot"
                        onPress={() => setCaptchaOk((v) => !v)}
                        style={[
                          styles.captcha,
                          {
                            borderColor: captchaOk ? ST.success : T.line,
                            backgroundColor: captchaOk ? ST.successSoft : T.surface,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.captchaBox,
                            captchaOk
                              ? { backgroundColor: ST.success, borderWidth: 0 }
                              : { borderWidth: 1.5, borderColor: T.line },
                          ]}
                        >
                          {captchaOk ? <Icon.check size={12} color="#fff" /> : null}
                        </View>
                        <Text style={styles.captchaText}>I&apos;m not a robot</Text>
                        <Icon.shield size={15} color={T.mutedSoft} />
                      </Touchable>
                    ) : null}
                    {SHOW_TRUST_DEVICE ? (
                      <Touchable
                        accessibilityLabel="Trust this device for 30 days"
                        onPress={() => setRemember((v) => !v)}
                        style={styles.rememberRow}
                      >
                        <View
                          style={[
                            styles.rememberBox,
                            remember
                              ? { backgroundColor: TONE.solid, borderWidth: 0 }
                              : { borderWidth: 1.5, borderColor: T.line },
                          ]}
                        >
                          {remember ? <Icon.check size={11} color={inkOn(TONE.solid)} /> : null}
                        </View>
                        <Text style={styles.rememberText}>Trust this device for 30 days</Text>
                      </Touchable>
                    ) : null}
                    <PrimaryButton
                      label={busy ? 'Signing in…' : 'Sign in'}
                      arrow={!busy}
                      loading={busy}
                      disabled={actionDisabled}
                      onPress={submitPassword}
                    />
                    <View style={styles.divider}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerText}>or</Text>
                      <View style={styles.dividerLine} />
                    </View>
                    <View style={styles.altRow}>
                      <Touchable
                        accessibilityLabel="Mobile or email OTP"
                        disabled={locked}
                        onPress={() => switchMode('otp')}
                        style={[styles.altBtn, locked ? styles.altBtnDisabled : null]}
                      >
                        <Icon.phone size={15} color={TONE.solid} />
                        <Text style={styles.altText}>Mobile / Email OTP</Text>
                      </Touchable>
                      {SHOW_SSO ? (
                        <Touchable
                          accessibilityLabel="College SSO"
                          disabled={locked}
                          onPress={() => switchMode('sso')}
                          style={[styles.altBtn, locked ? styles.altBtnDisabled : null]}
                        >
                          <Icon.shield size={15} color={TONE.solid} />
                          <Text style={styles.altText}>College SSO</Text>
                        </Touchable>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {mode === 'otp' ? (
                  <View style={styles.form}>
                    {!otpSent ? (
                      <>
                        <View style={styles.segment}>
                          {[
                            { k: 'sms' as const, l: 'Mobile', I: Icon.phone },
                            { k: 'email' as const, l: 'Email', I: Icon.mail },
                          ].map((o) => {
                            const on = otpChannel === o.k;
                            return (
                              <Touchable
                                key={o.k}
                                accessibilityLabel={o.l}
                                onPress={() => setOtpChannel(o.k)}
                                style={[styles.segmentBtn, on ? styles.segmentBtnOn : null]}
                              >
                                <o.I size={14} color={on ? TONE.solid : T.muted} />
                                <Text style={[styles.segmentText, { color: on ? T.ink : T.muted }]}>
                                  {o.l}
                                </Text>
                              </Touchable>
                            );
                          })}
                        </View>
                        {otpChannel === 'sms' ? (
                          <Field label="Registered mobile number">
                            <View style={styles.phoneRow}>
                              <View style={styles.ccBox}>
                                <Text style={styles.ccText}>+91</Text>
                              </View>
                              <FilteredField
                                value={mobile}
                                transform={(v) => v.replace(/\D/g, '').slice(0, 10)}
                                onChangeText={(v) => {
                                  setMobile(v);
                                  setDirtySinceLock(true); // identity edit re-enables Send OTP
                                }}
                                keyboardType="number-pad"
                                placeholder="10-digit number"
                                style={{ flex: 1 }}
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                              />
                            </View>
                          </Field>
                        ) : (
                          <Field label="Registered email">
                            <FilteredField
                              value={otpEmail}
                              transform={(v) => v.replace(/\s/g, '')}
                              onChangeText={(v) => {
                                setOtpEmail(v);
                                setDirtySinceLock(true); // identity edit re-enables Send OTP
                              }}
                              keyboardType="email-address"
                              autoCapitalize="none"
                              placeholder="you@college.edu"
                              returnKeyType="done"
                              onSubmitEditing={() => Keyboard.dismiss()}
                            />
                          </Field>
                        )}
                        <PrimaryButton
                          label={busy ? 'Sending…' : 'Send OTP'}
                          loading={busy}
                          disabled={actionDisabled || rateLimited}
                          onPress={sendOtp}
                        />
                        <Text style={styles.centerHint}>
                          {otpChannel === 'sms'
                            ? 'A 6-digit code will be sent by SMS. Standard rates may apply.'
                            : 'A 6-digit code will be emailed to your registered address.'}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.bodyMuted}>
                          Enter the 6-digit code sent to{' '}
                          <Text style={styles.mono}>{otpDest()}</Text>.{' '}
                          <Text
                            style={[styles.changeLink, locked ? { opacity: 0.4 } : null]}
                            onPress={locked ? undefined : () => setOtpSent(false)}
                          >
                            Change
                          </Text>
                        </Text>
                        <OtpRow value={otp} onChange={setOtp} refs={otpRefs} />
                        <View style={styles.otpMeta}>
                          <Text style={styles.metaText}>
                            {otpExpiry > 0 ? (
                              <>
                                Code expires in{' '}
                                <Text
                                  style={[
                                    styles.metaMono,
                                    { color: otpExpiry <= 20 ? ST.danger : T.muted },
                                  ]}
                                >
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
                              onPress={sendOtp}
                            >
                              <Text
                                style={[
                                  styles.linkText,
                                  { color: resendDisabled ? T.mutedSoft : TONE.ink },
                                ]}
                              >
                                Resend code
                              </Text>
                            </Touchable>
                          )}
                        </View>
                        <PrimaryButton
                          label={busy ? 'Verifying…' : 'Verify & sign in'}
                          arrow={!busy}
                          loading={busy}
                          // Disable once the code has expired — no point hitting verify.
                          disabled={actionDisabled || otpExpiry <= 0}
                          onPress={verifyOtp}
                        />
                        <Text style={styles.centerHint}>
                          Never share this code. Our staff will never ask for it.
                        </Text>
                      </>
                    )}
                  </View>
                ) : null}

                {mode === 'sso' ? (
                  <View style={styles.formGap}>
                    {SSO.map((s) => (
                      <Touchable
                        key={s.id}
                        accessibilityLabel={s.label}
                        onPress={() => void fakeLogin()}
                        style={styles.ssoBtn}
                      >
                        <View style={styles.ssoIcon}>
                          <s.I size={16} color={TONE.solid} />
                        </View>
                        <Text style={styles.ssoText}>{s.label}</Text>
                        <Icon.arrowRight size={15} color={T.mutedSoft} />
                      </Touchable>
                    ))}
                    <Text style={styles.centerHint}>
                      You&apos;ll be redirected to your institution&apos;s secure identity provider.
                      We never see your SSO password.
                    </Text>
                  </View>
                ) : null}
              </>
            )}

            {/* Terms / Privacy */}
            <View style={styles.legal}>
              <Text style={styles.legalText}>
                By signing in you agree to the{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => openWeb('Terms', appConfig.legal.termsUrl)}
                >
                  Terms
                </Text>{' '}
                and{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => openWeb('Privacy Policy', appConfig.legal.privacyUrl)}
                >
                  Privacy Policy
                </Text>
                . This is a private system; unauthorised access is prohibited and monitored.
              </Text>
            </View>
          </View>
        </View>
      </AutoScrollProvider>
    </KeyboardAwareScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  hero: { position: 'relative', overflow: 'hidden', paddingHorizontal: 22, paddingBottom: 28 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 },
  logoBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: { fontFamily: FONTS.serif, fontSize: 21, color: '#fff' },
  appName: { fontFamily: FONTS.sansSemibold, fontSize: 18, color: '#fff', letterSpacing: -0.3 },
  appNameSuffix: { fontFamily: FONTS.sans, color: 'rgba(255,255,255,0.82)' },
  poweredBy: { fontFamily: FONTS.mono, fontSize: 10, color: 'rgba(255,255,255,0.72)' },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
    marginBottom: 14,
  },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  tagText: { fontFamily: FONTS.monoBold, fontSize: 10, color: '#fff', letterSpacing: 1.2 },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 28,
    color: '#fff',
    lineHeight: 31,
    marginBottom: 8,
  },
  heroSub: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.8)',
    lineHeight: 19,
  },
  section: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 30 },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: ST.successSoft,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    marginBottom: 16,
  },
  secureText: { fontFamily: FONTS.mono, fontSize: 11, color: ST.success },
  h2: { fontFamily: FONTS.serif, fontSize: 26, color: T.ink, marginBottom: 4 },
  sub: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, marginBottom: 20 },
  form: { gap: 13 },
  formGap: { gap: 10 },
  // alignSelf:'flex-start' keeps the tap target to the icon + text (not the full row).
  backToPwd: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginBottom: 16,
  },
  backToPwdText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  forgot: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: TONE.ink },
  eyeBtn: {
    position: 'absolute',
    right: 6,
    top: 5,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captcha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  captchaBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captchaText: { flex: 1, fontFamily: FONTS.sans, fontSize: 13, color: T.ink },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  rememberBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: T.lineSoft },
  dividerText: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  altRow: { flexDirection: 'row', gap: 9 },
  altBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 11,
  },
  altBtnDisabled: { opacity: 0.5 },
  altText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },
  segment: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surfaceAlt,
    padding: 3,
    borderRadius: 10,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9,
    borderRadius: 7,
  },
  segmentBtnOn: { backgroundColor: T.surface },
  segmentText: { fontFamily: FONTS.sansMedium, fontSize: 12.5 },
  phoneRow: { flexDirection: 'row', gap: 8 },
  ccBox: {
    width: 62,
    height: 46,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 11,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ccText: { fontFamily: FONTS.mono, fontSize: 14.5, color: T.muted },
  centerHint: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    lineHeight: 17,
  },
  bodyMuted: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, lineHeight: 20 },
  mono: { fontFamily: FONTS.mono, color: T.ink },
  changeLink: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: TONE.ink },
  otpMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft },
  metaMono: { fontFamily: FONTS.monoBold, fontSize: 12 },
  linkText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  ssoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 48,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 11,
    paddingHorizontal: 16,
  },
  ssoIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ssoText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  legal: { marginTop: 22, paddingTop: 16, borderTopWidth: 1, borderTopColor: T.lineSoft },
  legalText: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft, lineHeight: 18 },
  legalLink: { color: TONE.ink, textDecorationLine: 'underline' },
});
