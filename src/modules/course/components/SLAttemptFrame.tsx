// The frame every non-objective self-learning player shares (web AttemptFrame, handoff §11):
// header (close, kicker, title, timer), the proctoring alert, the opening / "open on another
// device" / "continued on another device" / error states, and the "Leave this activity?" sheet.
// The player supplies only its running body + footer. Pair with useSLAttempt.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
// RN's KeyboardAvoidingView no-ops on Android here (edge-to-edge) — same as the case-study module.
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useKeyboard } from '@core/hooks';

import { Icon } from '../Icons';
import type { SLAttemptApi } from '../hooks/useSLAttempt';
import { fmtClock } from '../selflearn/flow';
import { FONTS, ORANGE, ST, T, type Tone } from '../theme';
import {
  mBody,
  mk,
  SLButton,
  SLGhost,
  SLOfflineBanner,
  SLSheet,
  slStyles,
  SLTimerChip,
} from './SLAtoms';

export const SLAttemptFrame = ({
  A,
  tone,
  insets,
  kicker,
  title,
  graded,
  onClose,
  body,
  foot,
  sheets,
  canLeaveFreely,
  onSkipped,
  startingText,
}: {
  A: SLAttemptApi;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  graded: boolean;
  onClose: () => void;
  /** The running body (fills the space between header and footer). */
  body: ReactNode;
  foot: ReactNode;
  /** The player's own sheets (submit dialog …), rendered above everything. */
  sheets?: ReactNode;
  /** true → closing never asks (e.g. nothing to lose yet). */
  canLeaveFreely?: boolean;
  /** "Next step" from the `empty` (no practice questions) state; defaults to onClose. */
  onSkipped?: () => void;
  /** Loading copy while the attempt opens, when it can take a while. */
  startingText?: string;
}): JSX.Element => {
  const [leave, setLeave] = useState(false);
  const keyboard = useKeyboard();
  const p = A.payload;
  const pr = p?.proctoring;
  const running = A.phase === 'running' || A.phase === 'submitting';
  const proctored = !!pr?.enabled && (pr.tab_switch_limit > 0 || pr.block_copy_paste);
  const timed = !!p?.block.time_limit_sec;
  const showTimer = A.remaining != null && (timed || A.remaining <= 24 * 3600);

  const tryClose = (): void => {
    if (running && proctored && !canLeaveFreely) setLeave(true);
    else onClose();
  };
  // ⚠️ PLATFORM: Android-only — hardware back asks before leaving (same as ✕); iOS uses ✕.
  const backRef = useRef<() => void>(() => undefined);
  backRef.current = () => (leave ? setLeave(false) : tryClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const footer = (children: ReactNode): JSX.Element => (
    <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>{children}</View>
  );
  const card = (t: string, b: string | null): JSX.Element => (
    <View style={[slStyles.card, { marginTop: 16, marginHorizontal: 14 }]}>
      <Text style={styles.cardTitle}>{t}</Text>
      {b ? <Text style={[mBody(), { marginTop: 6 }]}>{b}</Text> : null}
    </View>
  );

  let content: ReactNode;
  let footEl: ReactNode = null;
  if (A.phase === 'starting' || A.phase === 'submitted') {
    content = (
      <View style={styles.center}>
        <ActivityIndicator color={tone.solid} />
        <Text style={[mBody(), { marginTop: 10, textAlign: 'center', paddingHorizontal: 24 }]}>
          {A.phase === 'starting' ? (startingText ?? 'Opening…') : 'Submitted'}
        </Text>
      </View>
    );
  } else if (A.phase === 'elsewhere') {
    content = card(
      'Open on another device',
      'This activity is already in progress on another device or in the web app. Continue here instead? The other one will stop saving.',
    );
    footEl = footer(
      <>
        <SLGhost label="Back" onPress={onClose} />
        <SLButton
          label="Continue here"
          color={tone.solid}
          onPress={A.continueHere}
          style={{ flex: 1 }}
        />
      </>,
    );
  } else if (A.phase === 'taken') {
    content = card(
      'Continued on another device',
      'You opened this activity somewhere else, so this device has stopped saving.',
    );
    footEl = footer(
      <SLButton label="Back to module" color={tone.solid} onPress={onClose} style={{ flex: 1 }} />,
    );
  } else if (A.phase === 'empty') {
    content = card('Nothing to practise here', A.error);
    footEl = footer(
      <SLButton
        label="Next step"
        color={tone.solid}
        arrow
        onPress={onSkipped ?? onClose}
        style={{ flex: 1 }}
      />,
    );
  } else if (A.phase === 'error') {
    content = card('Couldn’t open this activity', A.error);
    footEl = footer(
      <>
        <SLGhost label="Back" onPress={onClose} />
        <SLButton
          label={A.retryIn ? `Try again in ${fmtClock(A.retryIn)}` : 'Try again'}
          color={tone.solid}
          disabled={!!A.retryIn}
          onPress={A.retryStart}
          style={{ flex: 1 }}
        />
      </>,
    );
  } else {
    content = body;
    // Typing needs the room: the action row comes back with the keyboard down.
    footEl = foot && !keyboard.visible ? footer(foot) : null;
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headRow}>
          <Touchable accessibilityLabel="Back to module" onPress={tryClose} style={styles.close}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={mk(graded ? ORANGE.ink : tone.ink)} numberOfLines={1}>
              {kicker}
            </Text>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          </View>
          {showTimer && A.remaining != null ? <SLTimerChip sec={A.remaining} /> : null}
        </View>
      </View>
      {A.offline ? <SLOfflineBanner /> : null}
      {A.proctorAlert ? (
        <Touchable
          accessibilityLabel="Dismiss"
          onPress={A.dismissProctorAlert}
          style={styles.alert}
        >
          <Icon.info size={14} color={ST.danger} style={{ marginTop: 1 }} />
          <Text style={styles.alertText}>{A.proctorAlert}</Text>
        </Touchable>
      ) : null}
      {A.error && running ? (
        <Touchable
          accessibilityLabel="Dismiss"
          onPress={() => A.setError(null)}
          style={styles.alert}
        >
          <Icon.info size={14} color={ST.danger} style={{ marginTop: 1 }} />
          <Text style={styles.alertText}>{A.error}</Text>
        </Touchable>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        <View style={{ flex: 1 }}>{content}</View>
        {footEl}
      </KeyboardAvoidingView>
      {A.phase === 'submitting' ? (
        <View style={[StyleSheet.absoluteFill, styles.busy]}>
          <ActivityIndicator color="#fff" />
          <Text style={styles.busyText}>Submitting…</Text>
        </View>
      ) : null}
      {running ? sheets : null}
      {leave ? (
        <SLSheet
          title="Leave this activity?"
          sub="It’s proctored and still in progress."
          bottomInset={insets.bottom}
          onClose={() => setLeave(false)}
          footer={
            <>
              <SLGhost label="Stay" h={44} style={{ flex: 1 }} onPress={() => setLeave(false)} />
              <SLButton
                label="Leave"
                color={ST.danger}
                h={44}
                fs={13.5}
                style={{ flex: 1 }}
                onPress={() => {
                  setLeave(false);
                  onClose();
                }}
              />
            </>
          }
        >
          <Text style={[mBody(), { paddingTop: 10, paddingBottom: 2 }]}>
            {timed
              ? 'Your answers are saved, but the timer keeps running and leaving is recorded. Come back and submit before time runs out.'
              : 'Your answers are saved and leaving is recorded. Come back to finish and submit.'}
          </Text>
        </SLSheet>
      ) : null}
    </View>
  );
};

/** A confirm-submit sheet with the doc's copy. */
export const SLSubmitSheet = ({
  title,
  sub,
  insets,
  tone,
  onCancel,
  onSubmit,
  children,
  submitLabel = 'Submit',
  disabled,
}: {
  title: string;
  sub: string;
  insets: EdgeInsets;
  tone: Tone;
  onCancel: () => void;
  onSubmit: () => void;
  children?: ReactNode;
  submitLabel?: string;
  disabled?: boolean;
}): JSX.Element => (
  <SLSheet
    title={title}
    sub={sub}
    bottomInset={insets.bottom}
    onClose={onCancel}
    footer={
      <>
        <SLGhost label="Keep going" h={44} style={{ flex: 1 }} onPress={onCancel} />
        <SLButton
          label={submitLabel}
          color={tone.solid}
          h={44}
          fs={13.5}
          disabled={disabled}
          style={{ flex: 1 }}
          onPress={onSubmit}
        />
      </>
    }
  >
    <View style={{ paddingTop: 10, paddingBottom: 2 }}>{children}</View>
  </SLSheet>
);

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 70, backgroundColor: T.bg },
  header: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  cardTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  alert: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: ST.dangerSoft,
    borderBottomWidth: 1,
    borderBottomColor: `${ST.danger}33`,
  },
  alertText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 10,
    paddingHorizontal: 14,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  busy: {
    zIndex: 80,
    backgroundColor: 'rgba(18,16,14,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  busyText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 13 },
});
