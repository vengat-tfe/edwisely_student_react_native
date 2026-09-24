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
// The host keeps its own auto re-check on foreground, so the test opens as soon as step 2 is done.
// Returning students don't see step 1 at all: iOS can't report the Settings toggle, but once a
// Guided Access session has been seen on this device (hasUsedGuidedAccess) the setup is known to be
// done, so only "start it" is shown. A link brings the setup step back in case they've since turned
// Guided Access off in Settings.
//
// ⚠️ PLATFORM: iOS-only (Guided Access). Render it only for the iOS GUIDED_ACCESS_OFF failure.
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';

import { hasUsedGuidedAccess, useGuidedAccessActive } from '@core/hooks';
import { useTheme } from '@core/theme';

import { GuidedAccessGuide } from './GuidedAccessGuide';
import { Touchable } from './Touchable';

type SetupStep = 1 | 2;

const STEPS: Record<SetupStep, { title: string; body: string }> = {
  1: {
    title: 'Turn on Guided Access (one time)',
    body: "Settings → Accessibility → Guided Access → ON. Then open Passcode Settings and set a passcode you'll remember — you need it to exit after the test.",
  },
  2: {
    title: 'Start it here',
    body: 'Come back to this screen, triple-click the side button (the Home button on iPhones that have one), then tap Start. The test opens automatically.',
  },
};

export const GuidedAccessSetupPanel = (): JSX.Element => {
  const { colors, typography } = useTheme();
  // Read once on mount: a returning student (setup already done) sees only the "start it" step.
  const [usedBefore] = useState(hasUsedGuidedAccess);
  const [showSetup, setShowSetup] = useState(!usedBefore);
  const [active, setActive] = useState<SetupStep>(usedBefore ? 2 : 1);
  const visibleSteps: SetupStep[] = showSetup ? [1, 2] : [2];
  const wentToSettings = useRef(false);
  // Polling while the panel is up records the moment the student starts a session (so the NEXT
  // test skips step 1) — the host's own re-check then closes the popup and enters the test.
  useGuidedAccessActive(true);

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
        {showSetup
          ? 'This test locks your iPhone to the app. Already set it up before? Skip to step 2.'
          : 'Guided Access is already set up on this iPhone — just start it.'}
      </Text>
      {visibleSteps.map((n) => {
        const on = active === n;
        return (
          <Touchable
            key={n}
            accessibilityLabel={`Step ${n}: ${STEPS[n].title}`}
            onPress={() => setActive(n)}
            style={[
              styles.step,
              {
                borderColor: on ? colors.primary : colors.border,
                backgroundColor: on ? colors.primary + '0F' : 'transparent',
              },
            ]}
          >
            {showSetup ? (
              <View
                style={[styles.num, { backgroundColor: on ? colors.primary : colors.surfaceMuted }]}
              >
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
              </View>
            ) : null}
            <View style={styles.stepText}>
              <Text
                style={[
                  styles.stepTitle,
                  { color: colors.text, fontFamily: typography.fontFamilyBold },
                ]}
              >
                {showSetup ? STEPS[n].title : 'Start Guided Access'}
              </Text>
              <Text
                style={[
                  styles.stepBody,
                  { color: colors.textMuted, fontFamily: typography.fontFamily },
                ]}
              >
                {STEPS[n].body}
              </Text>
              {n === 1 ? (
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

      {!showSetup ? (
        <Touchable
          accessibilityLabel="Show how to turn on Guided Access"
          onPress={() => {
            setShowSetup(true);
            setActive(1);
          }}
          style={styles.setupLink}
        >
          <Text
            style={[
              styles.setupLinkTx,
              { color: colors.primary, fontFamily: typography.fontFamilyBold },
            ]}
          >
            Turned it off in Settings? Show how to turn it on
          </Text>
        </Touchable>
      ) : null}

      <View style={styles.guide}>
        <GuidedAccessGuide variant={active === 1 ? 'turn-on' : 'start'} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  intro: { fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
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
  setupLink: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 6 },
  setupLinkTx: { fontSize: 12.5 },
  guide: { marginTop: 4 },
});
