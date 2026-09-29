// Guided Access setup panel — the iOS replacement for the one-line GUIDED_ACCESS_OFF pre-flight
// failure. Enabling Guided Access is TWO steps, and students kept missing the second one:
//   1. (one time) turn it ON in Settings → Accessibility → Guided Access, with a passcode;
//   2. back in the app, triple-click the side button → Start. The pre-flight only passes once a
//      session is actually RUNNING (iOS can't tell us the Settings toggle alone is on).
// It carries no heading of its own: the host renders GUIDED_ACCESS_OFF as a regular issue row
// (dot + title) and puts this panel under it, so it reads as ONE of the pre-flight issues.
// Each step has its own animated walk-through (GuidedAccessGuide). "Open Settings" uses the only
// Apple-sanctioned link, Linking.openSettings(), which lands on this app's own Settings page — the
// step-1 animation starts from exactly there. Coming back from Settings flips the panel to step 2.
// The host keeps its own auto re-check on foreground, but STARTING Guided Access doesn't reliably
// move AppState — so the panel watches the session itself and calls `onStarted` the moment one
// begins. The host re-runs its pre-flight there and, if nothing else is failing, enters the test
// straight away: the student never has to tap "Retry check".
// Step 1 shows TICKED ("Done", no Open Settings) while Guided Access looks set up, and falls back
// to the numbered step + Open Settings when it doesn't — re-evaluated continuously by
// useGuidedAccessSetup. ⚠️ The tick is INFERRED: iOS exposes no API for the Settings toggle
// (`isGuidedAccessEnabled` reports only a RUNNING session), so a live session ticks it, a
// remembered one is trusted for a short grace window, and otherwise step 1 re-opens with its
// instructions. Tapping the ticked step corrects it at once (markNotDone). A student who has the toggle on but has never run a session in
// this app (fresh install) sees step 1 un-ticked — unavoidable; step 1 opens with "Already on? Go
// to step 2."
//
// ⚠️ PLATFORM: iOS-only (Guided Access). Render it only for the iOS GUIDED_ACCESS_OFF failure.
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';

import { useGuidedAccessSetup } from '@core/hooks';
import { useTheme } from '@core/theme';

import Svg, { Path } from 'react-native-svg';

import { GuidedAccessGuide } from './GuidedAccessGuide';
import { Touchable } from './Touchable';

type SetupStep = 1 | 2;

/** Tick for a step 1 that's believed done. */
const CheckIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
    <Path
      d="M20 6 9 17l-5-5"
      stroke={color}
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const STEPS: Record<SetupStep, { title: string; body: string }> = {
  1: {
    title: 'Turn on Guided Access (one time)',
    body: "Already on? Go to step 2. Otherwise: Settings → Accessibility → Guided Access → ON, then open Passcode Settings and set a passcode you'll remember — you need it to exit after the test.",
  },
  2: {
    title: 'Start it here',
    body: 'Come back to this screen, triple-click the side button (the Home button on iPhones that have one), then tap Start. The test opens automatically, and your iPhone stays locked to this app.',
  },
};

interface GuidedAccessSetupPanelProps {
  /** Fired ONCE when a Guided Access session starts while the panel is up — re-run the pre-flight
   *  here (and enter the test when it passes). */
  onStarted?: () => void;
}

export const GuidedAccessSetupPanel = ({ onStarted }: GuidedAccessSetupPanelProps): JSX.Element => {
  const { colors, typography } = useTheme();
  // One poller drives both: whether step 1 is believed done (see header) and whether a session has
  // just started (so the host can enter the test with no "Retry check" tap).
  const { done: step1Done, active: gaActive, markNotDone } = useGuidedAccessSetup();
  const [active, setActive] = useState<SetupStep>(() => (step1Done ? 2 : 1));
  const wentToSettings = useRef(false);

  // Student tapped the ticked step → put them on the real step 1.
  useEffect(() => {
    if (!step1Done) setActive((cur) => (cur === 2 ? 1 : cur));
  }, [step1Done]);
  const onStartedRef = useRef(onStarted);
  onStartedRef.current = onStarted;
  const startedFired = useRef(false);
  useEffect(() => {
    if (!gaActive || startedFired.current) return;
    startedFired.current = true;
    onStartedRef.current?.();
  }, [gaActive]);

  // Back from Settings → step 1 is (presumably) done, so move the student on to step 2.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && wentToSettings.current) {
        wentToSettings.current = false;
        setActive(2);
      }
    });
    return () => sub.remove();
  }, []);

  const openSettings = (): void => {
    wentToSettings.current = true;
    void Linking.openSettings().catch(() => {
      wentToSettings.current = false;
    });
  };

  return (
    <View>
      <Text style={[styles.intro, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
        {step1Done
          ? 'Guided Access is already set up on this iPhone — just start it (step 2).'
          : 'This test locks your iPhone to the app. Already turned it on in Settings? Skip to step 2.'}
      </Text>
      {([1, 2] as const).map((n) => {
        const on = active === n;
        const done = n === 1 && step1Done;
        return (
          <Touchable
            key={n}
            accessibilityLabel={`Step ${n}: ${STEPS[n].title}`}
            onPress={() => (done ? markNotDone() : setActive(n))}
            style={[
              styles.step,
              {
                borderColor: on ? colors.primary : colors.border,
                backgroundColor: on ? colors.primary + '0F' : 'transparent',
              },
            ]}
          >
            <View
              style={[
                styles.num,
                {
                  backgroundColor: done
                    ? colors.success
                    : on
                      ? colors.primary
                      : colors.surfaceMuted,
                },
              ]}
            >
              {done ? (
                <CheckIcon color={colors.onPrimary} />
              ) : (
                <Text
                  style={[
                    styles.numTx,
                    {
                      color: on ? colors.onPrimary : colors.textMuted,
                      fontFamily: typography.fontFamilyBold,
                    },
                  ]}
                >
                  {n}
                </Text>
              )}
            </View>
            <View style={styles.stepText}>
              <View style={styles.titleRow}>
                <Text
                  style={[
                    styles.stepTitle,
                    { color: colors.text, fontFamily: typography.fontFamilyBold },
                  ]}
                >
                  {STEPS[n].title}
                </Text>
                {done ? (
                  <Text
                    style={[
                      styles.donePill,
                      {
                        color: colors.success,
                        backgroundColor: colors.success + '1A',
                        fontFamily: typography.fontFamilyBold,
                      },
                    ]}
                  >
                    Done
                  </Text>
                ) : null}
              </View>
              <Text
                style={[
                  styles.stepBody,
                  { color: colors.textMuted, fontFamily: typography.fontFamily },
                ]}
              >
                {done
                  ? 'Already turned on on this iPhone. Tap here if you have turned it off since.'
                  : STEPS[n].body}
              </Text>
              {n === 1 && !done ? (
                <Touchable
                  accessibilityLabel="Open Settings"
                  onPress={openSettings}
                  style={[styles.settingsBtn, { backgroundColor: colors.primary }]}
                >
                  <Text
                    style={[
                      styles.settingsTx,
                      { color: colors.onPrimary, fontFamily: typography.fontFamilyBold },
                    ]}
                  >
                    Open Settings
                  </Text>
                </Touchable>
              ) : null}
            </View>
          </Touchable>
        );
      })}

      <View style={styles.guide}>
        <GuidedAccessGuide variant={active === 1 ? 'turn-on' : 'start'} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  intro: { fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  donePill: {
    fontSize: 10,
    lineHeight: 15,
    paddingHorizontal: 6,
    borderRadius: 7,
    overflow: 'hidden',
  },
  step: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  num: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numTx: { fontSize: 12 },
  stepText: { flex: 1, minWidth: 0 },
  stepTitle: { fontSize: 13.5, lineHeight: 19 },
  stepBody: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  settingsBtn: {
    alignSelf: 'flex-start',
    marginTop: 9,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  settingsTx: { fontSize: 12.5 },
  guide: { marginTop: 4 },
});
