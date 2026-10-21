// Post-exam Guided Access exit (iOS) — ONE app-wide mechanism for EVERY way an exam can end.
//
// A student can leave an exam many ways: submit (→ Submitted/receipt), "Leave without submitting",
// faculty end / force-submit / remove, a load error, back to the intro… Each lands on a different
// page, and any of them can leave the iPhone still locked in Guided Access with no guidance. So
// instead of wrapping individual landing pages:
//   • every exam screen renders <GuidedAccessExamMarker /> inside its <ExamSessionGuard>;
//   • when the LAST marker unmounts (the exam screen is gone, however it left), the exit is ARMED;
//   • <GuidedAccessExitHost /> (mounted once at the app root, like LoaderHost) then checks Guided
//     Access and, if it's still on, covers the whole app with a blocking "Turn off Guided Access"
//     page until it's actually off. Not armed during an exam, and never on the intro page while a
//     student is turning Guided Access ON to start one — the exam hasn't been left yet.
//   • every intro / instructions page renders <GuidedAccessIntroMarker />: a student can turn
//     Guided Access ON in the pre-flight popup and then tap Back without starting. Leaving the intro
//     page arms the same check — unless an exam screen opened (intro → exam is not an exit).
//
// "Off" must be CONFIRMED, not just seen once: while the student has the Guided Access menu open
// (triple-click → passcode → End / Resume) iOS suspends the session and the check reads OFF.
//   • once blocked, it only opens after OFF is read continuously for OFF_CONFIRM_MS with the app in
//     the foreground (the menu makes the app inactive → the streak resets);
//   • it keeps checking for REARM_WINDOW_MS after opening — if Guided Access reads ON again
//     (Resume), it re-blocks at once;
//   • never in Guided Access → disarms on the first check, nothing is shown.
//
// Safe by construction: it only arms AFTER the exam screen is gone (all submit/save calls were made
// by then); a failed state check reads as "off" (checkGuidedAccess), so a broken check can't trap
// the student; and the copy gives the force-restart escape hatch for a forgotten passcode. A short
// ARM_DELAY_MS means a momentary remount of an exam screen (loading swap, resume) never arms it.
//
// ⚠️ PLATFORM: iOS-only. On Android the marker and host are inert (Guided Access doesn't exist).
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { checkGuidedAccess } from '@core/hooks';
import { enterExamScreen } from '@core/utils';
import { useTheme } from '@core/theme';

import { GuidedAccessGuide } from './GuidedAccessGuide';

const IS_IOS = Platform.OS === 'ios';
const POLL_MS = 700;
/** How long Guided Access must read OFF (app in foreground) before the page opens. Longer than a
 *  flicker; the Guided Access menu itself keeps the app inactive, which resets the streak. */
const OFF_CONFIRM_MS = 1500;
/** After opening, keep watching this long in case the "off" reading was the menu (Resume). */
const REARM_WINDOW_MS = 15000;
/** Exam screen gone for this long before arming — rides out a momentary remount. */
const ARM_DELAY_MS = 800;

// ── Exam-presence store (module-level, like the loader seam) ─────────────────────────────────
let mountedExams = 0;
let armed = false;
let armTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(armed: boolean) => void>();
const setArmed = (next: boolean): void => {
  armed = next;
  listeners.forEach((l) => l(next));
};

/** Arm the exit check once nothing exam-related is on screen (after ARM_DELAY_MS). */
const scheduleArm = (): void => {
  if (armTimer) clearTimeout(armTimer);
  armTimer = setTimeout(() => {
    armTimer = null;
    if (mountedExams === 0) setArmed(true);
  }, ARM_DELAY_MS);
};

/**
 * Render inside every exam screen's <ExamSessionGuard>. While mounted, the exit page is held off;
 * once the exam screen goes away (by ANY route), the post-exam Guided Access check is armed.
 */
export const GuidedAccessExamMarker = (): null => {
  // Cross-platform exam presence — anything that would yank the student out of a live exam
  // (the push-notification tap, the in-app banner) checks this. Registered on BOTH platforms,
  // unlike the Guided-Access arming below, which is iOS-only.
  useEffect(() => enterExamScreen(), []);
  useEffect(() => {
    if (!IS_IOS) return undefined;
    mountedExams += 1;
    if (armTimer) {
      clearTimeout(armTimer);
      armTimer = null;
    }
    if (armed) setArmed(false);
    return () => {
      mountedExams -= 1;
      scheduleArm();
    };
  }, []);
  return null;
};

/**
 * Render on every assessment intro / instructions page (where the pre-flight asks the student to
 * turn Guided Access ON). Unlike the exam marker it does NOT hold the exit page off while mounted —
 * Guided Access is supposed to be on there. It only arms the check when the page is LEFT; going on
 * into the exam doesn't count (the exam marker mounts within ARM_DELAY_MS and cancels it).
 */
export const GuidedAccessIntroMarker = (): null => {
  useEffect(() => {
    if (!IS_IOS) return undefined;
    return () => scheduleArm();
  }, []);
  return null;
};

type GateState = 'checking' | 'blocked' | 'open';

/** Poll + confirm-off state machine (see header). Runs only while `enabled`. */
const useExitGateState = (enabled: boolean): GateState => {
  const [gate, setGate] = useState<GateState>('checking');
  useEffect(() => {
    if (!enabled) return undefined;
    setGate('checking');
    let alive = true;
    let first = true;
    let everBlocked = false;
    let offSince: number | null = null;
    const tick = async (): Promise<void> => {
      const on = await checkGuidedAccess();
      if (!alive) return;
      if (first) {
        first = false;
        // Never in Guided Access → open straight away (no confirm delay for the common case).
        if (!on) {
          setGate('open');
          return;
        }
      }
      if (on) {
        everBlocked = true;
        offSince = null;
        setGate('blocked');
        return;
      }
      if (!everBlocked) return;
      // Reads OFF — but the Guided Access menu (End / Resume) also reads OFF. Only count it while
      // the app is truly in the foreground, and only open once it has stayed off long enough.
      if (AppState.currentState !== 'active') {
        offSince = null;
        return;
      }
      offSince ??= Date.now();
      if (Date.now() - offSince >= OFF_CONFIRM_MS) setGate('open');
    };
    void tick();
    const id = setInterval(() => void tick(), POLL_MS);
    const sub = AppState.addEventListener('change', () => void tick());
    return () => {
      alive = false;
      clearInterval(id);
      sub.remove();
    };
  }, [enabled]);
  return gate;
};

const STEPS = [
  'Triple-click the side button (the Home button on iPhones that have one).',
  'Enter your Guided Access passcode, or use Face ID / Touch ID.',
  'Tap End in the top-left corner.',
];

const LockIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Rect x={3} y={11} width={18} height={11} rx={2} stroke={color} strokeWidth={2} />
    <Path
      d="M7 11V7a5 5 0 0 1 10 0v4"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

/** Mount ONCE at the app root (AppProviders). Inert on Android. */
export const GuidedAccessExitHost = (): JSX.Element | null => {
  const [isArmed, setIsArmed] = useState(armed);
  useEffect(() => {
    if (!IS_IOS) return undefined;
    listeners.add(setIsArmed);
    setIsArmed(armed);
    return () => {
      listeners.delete(setIsArmed);
    };
  }, []);

  const gate = useExitGateState(IS_IOS && isArmed);
  const wasBlocked = useRef(false);
  if (gate === 'blocked') wasBlocked.current = true;

  // Disarm once it's settled open: immediately if it never blocked, else after the re-arm window.
  useEffect(() => {
    if (!isArmed || gate !== 'open') return undefined;
    const t = setTimeout(
      () => {
        wasBlocked.current = false;
        setArmed(false);
      },
      wasBlocked.current ? REARM_WINDOW_MS : 0,
    );
    return () => clearTimeout(t);
  }, [isArmed, gate]);

  if (!IS_IOS || !isArmed || gate !== 'blocked') return null;
  return <GuidedAccessExitScreen />;
};

const GuidedAccessExitScreen = (): JSX.Element => {
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      accessibilityViewIsModal
    >
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.icon, { backgroundColor: colors.warning + '1F' }]}>
          <LockIcon color={colors.warning} />
        </View>
        <Text
          style={[styles.title, { color: colors.text, fontFamily: typography.fontFamilySerif }]}
        >
          Turn off Guided Access
        </Text>
        <Text style={[styles.sub, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
          You&apos;ve left the test, but your iPhone is still locked to this app. Turn off Guided
          Access to continue — this screen unlocks by itself once it&apos;s off.
        </Text>

        <View style={styles.guide}>
          <GuidedAccessGuide variant="end" />
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.stepRow, i > 0 && { marginTop: 10 }]}>
              <View style={[styles.num, { backgroundColor: colors.primary }]}>
                <Text
                  style={[
                    styles.numTx,
                    { color: colors.onPrimary, fontFamily: typography.fontFamilyBold },
                  ]}
                >
                  {i + 1}
                </Text>
              </View>
              <Text
                style={[styles.stepTx, { color: colors.text, fontFamily: typography.fontFamily }]}
              >
                {s}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.waitRow}>
          <View style={[styles.waitDot, { backgroundColor: colors.warning }]} />
          <Text
            style={[styles.waitTx, { color: colors.textMuted, fontFamily: typography.fontFamily }]}
          >
            Waiting for Guided Access to turn off…
          </Text>
        </View>

        <Text style={[styles.help, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
          <Text style={{ fontFamily: typography.fontFamilyBold }}>Forgot the passcode? </Text>
          Force-restart your iPhone: press and release Volume Up, press and release Volume Down,
          then hold the side button until the Apple logo appears. Restarting ends Guided Access.
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  // Absolute-fill overlay above the whole app (NOT a native Modal — see CLAUDE.md), below the
  // loader/toast/dialog hosts that are mounted after it.
  root: { ...StyleSheet.absoluteFillObject, zIndex: 900 },
  body: { paddingHorizontal: 20, paddingTop: 28, alignItems: 'stretch' },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 24, lineHeight: 30, textAlign: 'center' },
  sub: { fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginTop: 6 },
  guide: { marginTop: 20 },
  card: { marginTop: 14, borderWidth: 1, borderRadius: 14, padding: 14 },
  stepRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numTx: { fontSize: 12 },
  stepTx: { flex: 1, fontSize: 13.5, lineHeight: 20 },
  waitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  waitDot: { width: 8, height: 8, borderRadius: 4 },
  waitTx: { fontSize: 12.5 },
  help: { fontSize: 12, lineHeight: 18, marginTop: 18, textAlign: 'center' },
});
