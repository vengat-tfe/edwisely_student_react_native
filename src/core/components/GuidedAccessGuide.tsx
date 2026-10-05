// Guided Access how-to animation (iOS). A looping, captioned mock-iPhone that shows the student
// EXACTLY what to do — students kept getting stuck on the words alone. Three variants:
//   • 'turn-on' — one-time Settings walk-through: ‹ Settings → Accessibility → Guided Access → ON
//                 → Passcode Settings. Starts on the app's own Settings page, because that's where
//                 Linking.openSettings() lands (iOS gives apps no deep link to Guided Access).
//   • 'start'   — triple-click the side button → tap Start (locks the app for the test).
//   • 'end'     — triple-click → passcode / Face ID → tap End (unlocks after the test).
//
// Built from plain Views on purpose: on the New Architecture a `transform` on a view that CONTAINS
// a react-native-svg element throws (see Touchable.tsx). Only SVG-free views are transformed here;
// the one SVG (the done check) sits under an opacity-only fade. The mock's text uses the system
// font + fontWeight on purpose — it imitates iOS's own (SF) chrome, not the app's typography.
//
// ⚠️ PLATFORM: depicts iOS UI. Only render it on iOS (Guided Access doesn't exist on Android).
import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@core/theme';

export type GuidedAccessGuideVariant = 'turn-on' | 'start' | 'end';

// The mock depicts iOS's own chrome, so it uses iOS system colours (not brand tokens) — that's
// what the student will actually see on their phone.
const IOS = {
  blue: '#007AFF',
  green: '#34C759',
  gray: '#8E8E93',
  toggleOff: '#E9E9EB',
  sep: '#D1D1D6',
  groupBg: '#F2F2F7',
  cell: '#FFFFFF',
  label: '#1C1C1E',
  frame: '#1C1C1E',
  sideBtn: '#48484A',
  skeleton: '#E3E3E8',
  dim: 'rgba(0,0,0,0.38)',
};

const PHONE_W = 132;
const PHONE_H = 250;
const BEZEL = 6;
const SCREEN_W = PHONE_W - BEZEL * 2;
const SIDE_BTN_TOP = 64;
const SIDE_BTN_H = 34;
/** Room either side of the phone for the side button's ripple + the click counter. */
const GUTTER = 46;

type SettingsPage = 'app' | 'root' | 'accessibility' | 'ga' | 'ga-passcode';
type Scene =
  | { kind: 'exam'; clicks: number }
  | { kind: 'ga-sheet'; mode: 'start' | 'end' }
  | { kind: 'passcode' }
  | { kind: 'done'; mode: 'start' | 'end' }
  | { kind: 'settings'; page: SettingsPage };
interface Step {
  scene: Scene;
  caption: string;
  ms: number;
}

const TRIPLE = 'Triple-click the side button';
const tripleClick = (): [Step, ...Step[]] => [
  { scene: { kind: 'exam', clicks: 0 }, caption: TRIPLE, ms: 900 },
  { scene: { kind: 'exam', clicks: 1 }, caption: TRIPLE, ms: 380 },
  { scene: { kind: 'exam', clicks: 2 }, caption: TRIPLE, ms: 380 },
  { scene: { kind: 'exam', clicks: 3 }, caption: TRIPLE, ms: 700 },
];

/** Non-empty per variant, so `steps[i] ?? steps[0]` is always a Step. */
const STEPS: Record<GuidedAccessGuideVariant, [Step, ...Step[]]> = {
  'turn-on': [
    {
      scene: { kind: 'settings', page: 'app' },
      caption: 'Tap ‹ Settings (top-left) to go back',
      ms: 1900,
    },
    { scene: { kind: 'settings', page: 'root' }, caption: 'Open Accessibility', ms: 1700 },
    {
      scene: { kind: 'settings', page: 'accessibility' },
      caption: 'Scroll down and tap Guided Access',
      ms: 1900,
    },
    { scene: { kind: 'settings', page: 'ga' }, caption: 'Turn Guided Access ON', ms: 1900 },
    {
      scene: { kind: 'settings', page: 'ga-passcode' },
      caption: "Open Passcode Settings and set a passcode you'll remember",
      ms: 2600,
    },
  ],
  start: [
    ...tripleClick(),
    {
      scene: { kind: 'ga-sheet', mode: 'start' },
      caption: 'Tap Start in the top-right corner',
      ms: 2000,
    },
    {
      scene: { kind: 'done', mode: 'start' },
      caption: 'Done — the app is now locked for your test',
      ms: 1900,
    },
  ],
  end: [
    ...tripleClick(),
    {
      scene: { kind: 'passcode' },
      caption: 'Enter your Guided Access passcode (or use Face ID)',
      ms: 2100,
    },
    {
      scene: { kind: 'ga-sheet', mode: 'end' },
      caption: 'Tap End in the top-left corner',
      ms: 2000,
    },
    { scene: { kind: 'done', mode: 'end' }, caption: 'Done — Guided Access is off', ms: 1900 },
  ],
};

interface GuidedAccessGuideProps {
  variant: GuidedAccessGuideVariant;
}

const GuidedAccessGuideImpl = ({ variant }: GuidedAccessGuideProps): JSX.Element => {
  const { colors, typography } = useTheme();
  const reduceMotion = useReducedMotion();
  const steps = STEPS[variant];
  const [step, setStep] = useState(0);

  // Restart from the top whenever the variant changes (e.g. the setup panel flips step 1 → 2).
  useEffect(() => setStep(0), [variant]);

  // Advance the timeline; loops forever while mounted.
  useEffect(() => {
    const cur = steps[step] ?? steps[0];
    const id = setTimeout(() => setStep((s) => (s + 1) % steps.length), cur.ms);
    return () => clearTimeout(id);
  }, [step, steps]);

  const { scene, caption } = steps[step] ?? steps[0];

  // Shared animation drivers.
  const fade = useSharedValue(1); // scene cross-fade (opacity only — safe over SVG)
  const ripple = useSharedValue(1); // side-button click ripple
  const sheet = useSharedValue(0); // Guided Access top bar sliding in
  const toggle = useSharedValue(0); // Settings switch off → on
  const pass = useSharedValue(0); // passcode dots filling 0 → 6
  const pulse = useSharedValue(0); // "tap here" highlight pulse

  useEffect(() => {
    pulse.value = reduceMotion
      ? 0.6
      : withRepeat(withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [pulse, reduceMotion]);

  // Scene-entry animations. Keyed on the step index so a repeated scene kind re-triggers.
  useEffect(() => {
    const s = steps[step]?.scene;
    if (!s) return;
    const prev = steps[(step - 1 + steps.length) % steps.length]?.scene;
    // Only cross-fade between DIFFERENT screens — the 3 click steps share one screen.
    if (!(s.kind === 'exam' && prev?.kind === 'exam' && s.clicks > 0)) {
      fade.value = 0;
      fade.value = withTiming(1, { duration: 220 });
    }
    if (s.kind === 'exam' && s.clicks > 0) {
      ripple.value = 0;
      ripple.value = withTiming(1, { duration: 340, easing: Easing.out(Easing.quad) });
    }
    if (s.kind === 'ga-sheet') {
      sheet.value = 0;
      sheet.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    }
    if (s.kind === 'settings') {
      if (s.page === 'ga') {
        toggle.value = 0;
        toggle.value = withDelay(700, withTiming(1, { duration: 260 }));
      } else {
        toggle.value = s.page === 'ga-passcode' ? 1 : 0;
      }
    }
    if (s.kind === 'passcode') {
      pass.value = 0;
      pass.value = withDelay(250, withTiming(6, { duration: 1300, easing: Easing.linear }));
    }
  }, [step, steps, fade, ripple, sheet, toggle, pass]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: 0.85 * (1 - ripple.value),
    transform: [{ scale: 0.5 + ripple.value * 1.3 }],
  }));

  const clicks = scene.kind === 'exam' ? scene.clicks : 0;
  const onDevice = variant !== 'turn-on';

  return (
    <View
      style={[styles.wrap, { backgroundColor: colors.surfaceMuted }]}
      accessible
      accessibilityLabel={`Animation: ${caption}`}
    >
      <View style={styles.stage}>
        {/* Phone */}
        <View style={styles.phone}>
          <View style={styles.screen}>
            <Animated.View style={[StyleSheet.absoluteFill, fadeStyle]}>
              {scene.kind === 'settings' ? (
                <SettingsScreen page={scene.page} pulse={pulse} toggle={toggle} />
              ) : scene.kind === 'passcode' ? (
                <PasscodeScreen pass={pass} />
              ) : (
                <>
                  <ExamMock />
                  {scene.kind === 'ga-sheet' ? (
                    <GaSheet mode={scene.mode} sheet={sheet} pulse={pulse} />
                  ) : null}
                  {scene.kind === 'done' ? <DoneBanner mode={scene.mode} /> : null}
                </>
              )}
            </Animated.View>
            <View style={styles.island} />
          </View>
        </View>

        {/* Side button (+ its click ripple) — only on the on-device variants. */}
        {onDevice ? (
          <>
            <View
              style={[styles.sideBtn, { backgroundColor: clicks > 0 ? IOS.blue : IOS.sideBtn }]}
            />
            <Animated.View pointerEvents="none" style={[styles.ripple, rippleStyle]} />
            {clicks > 0 ? (
              <View style={[styles.counter, { backgroundColor: IOS.blue }]}>
                <Text style={[styles.counterTx, { fontFamily: typography.fontFamilyBold }]}>
                  {clicks}×
                </Text>
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      <Text
        style={[styles.caption, { color: colors.text, fontFamily: typography.fontFamilyBold }]}
        numberOfLines={2}
      >
        {caption}
      </Text>
    </View>
  );
};

export const GuidedAccessGuide = memo(GuidedAccessGuideImpl);

// ── Scenes ──────────────────────────────────────────────────────────────────

/** A generic exam page — what the student is looking at when they triple-click. */
const ExamMock = (): JSX.Element => (
  <View style={[StyleSheet.absoluteFill, { backgroundColor: IOS.cell, paddingTop: 26 }]}>
    <View style={[styles.skel, { width: 58, height: 7, marginLeft: 10 }]} />
    <View style={[styles.skel, { width: 96, height: 5, marginLeft: 10, marginTop: 12 }]} />
    <View style={[styles.skel, { width: 80, height: 5, marginLeft: 10, marginTop: 5 }]} />
    {[0, 1, 2].map((i) => (
      <View key={i} style={styles.skelOption} />
    ))}
  </View>
);

/** The Guided Access control bar iOS slides in after the triple-click. */
const GaSheet = ({
  mode,
  sheet,
  pulse,
}: {
  mode: 'start' | 'end';
  sheet: SharedValue<number>;
  pulse: SharedValue<number>;
}): JSX.Element => {
  const barStyle = useAnimatedStyle(() => ({
    opacity: sheet.value,
    transform: [{ translateY: (1 - sheet.value) * -34 }],
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: sheet.value }));
  const left = mode === 'start' ? 'Options' : 'End';
  const right = mode === 'start' ? 'Start' : 'Resume';
  const target = mode === 'start' ? 'right' : 'left';
  return (
    <>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: IOS.dim }, dimStyle]}
        pointerEvents="none"
      />
      <Animated.View style={[styles.gaBar, barStyle]}>
        <View style={styles.gaSlot}>
          {target === 'left' ? <TapRing pulse={pulse} /> : null}
          <Text style={[styles.gaBtn, { color: target === 'left' ? IOS.blue : IOS.gray }]}>
            {left}
          </Text>
        </View>
        <Text style={styles.gaTitle}>Guided Access</Text>
        <View style={styles.gaSlot}>
          {target === 'right' ? <TapRing pulse={pulse} /> : null}
          <Text
            style={[
              styles.gaBtn,
              { color: target === 'right' ? IOS.blue : IOS.gray, textAlign: 'right' },
            ]}
          >
            {right}
          </Text>
        </View>
      </Animated.View>
    </>
  );
};

const DoneBanner = ({ mode }: { mode: 'start' | 'end' }): JSX.Element => (
  <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: IOS.dim }]}>
    <View style={styles.doneCard}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
        <Path
          d="M20 6 9 17l-5-5"
          stroke={IOS.green}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text style={styles.doneTx}>
        {mode === 'start' ? 'Guided Access\nStarted' : 'Guided Access\nEnded'}
      </Text>
    </View>
  </View>
);

const PasscodeScreen = ({ pass }: { pass: SharedValue<number> }): JSX.Element => (
  <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: IOS.groupBg }]}>
    <Text style={styles.passTitle}>Enter Passcode</Text>
    <View style={styles.passRow}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <PassDot key={i} index={i} pass={pass} />
      ))}
    </View>
    <Text style={styles.passHint}>or look at your iPhone{'\n'}for Face ID</Text>
  </View>
);

const PassDot = ({ index, pass }: { index: number; pass: SharedValue<number> }): JSX.Element => {
  const style = useAnimatedStyle(() => ({
    backgroundColor: pass.value > index + 0.5 ? IOS.label : 'transparent',
  }));
  return <Animated.View style={[styles.passDot, style]} />;
};

/** A small, faithful slice of iOS Settings for the one-time "turn it on" walk-through. */
const SettingsScreen = ({
  page,
  pulse,
  toggle,
}: {
  page: SettingsPage;
  pulse: SharedValue<number>;
  toggle: SharedValue<number>;
}): JSX.Element => {
  const cfg = SETTINGS_PAGES[page];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: IOS.groupBg, paddingTop: 22 }]}>
      <View style={styles.navRow}>
        <View style={styles.navBackSlot}>
          {cfg.back ? (
            <>
              {cfg.highlight === 'back' ? <TapRing pulse={pulse} /> : null}
              <Text style={styles.navBack}>‹ {cfg.back}</Text>
            </>
          ) : null}
        </View>
      </View>
      <Text style={styles.navTitle}>{cfg.title}</Text>
      {cfg.section ? <Text style={styles.section}>{cfg.section}</Text> : null}
      <View style={styles.group}>
        {cfg.rows.map((r, i) => (
          <View key={r} style={[styles.cell, i > 0 && styles.cellSep]}>
            {cfg.highlight === r ? <RowPulse pulse={pulse} /> : null}
            <Text style={styles.cellTx} numberOfLines={1}>
              {r}
            </Text>
            {cfg.toggleRow === r ? <Toggle toggle={toggle} /> : <Text style={styles.chev}>›</Text>}
          </View>
        ))}
      </View>
    </View>
  );
};

const SETTINGS_PAGES: Record<
  SettingsPage,
  {
    title: string;
    back?: string;
    section?: string;
    rows: string[];
    highlight?: string;
    toggleRow?: string;
  }
> = {
  // Linking.openSettings() lands on the APP's own page — step one is getting back to Settings.
  app: {
    title: 'This app',
    back: 'Settings',
    rows: ['Notifications', 'Camera', 'Cellular Data'],
    highlight: 'back',
  },
  root: {
    title: 'Settings',
    rows: ['General', 'Accessibility', 'Privacy & Security'],
    highlight: 'Accessibility',
  },
  accessibility: {
    title: 'Accessibility',
    back: 'Settings',
    section: 'GENERAL',
    rows: ['Guided Access', 'Siri', 'Accessibility Shortcut'],
    highlight: 'Guided Access',
  },
  ga: {
    title: 'Guided Access',
    back: 'Accessibility',
    rows: ['Guided Access', 'Passcode Settings', 'Time Limits'],
    toggleRow: 'Guided Access',
  },
  'ga-passcode': {
    title: 'Guided Access',
    back: 'Accessibility',
    rows: ['Guided Access', 'Passcode Settings', 'Time Limits'],
    toggleRow: 'Guided Access',
    highlight: 'Passcode Settings',
  },
};

const Toggle = ({ toggle }: { toggle: SharedValue<number> }): JSX.Element => {
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(toggle.value, [0, 1], [IOS.toggleOff, IOS.green]),
  }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: toggle.value * 10 }] }));
  return (
    <Animated.View style={[styles.toggle, track]}>
      <Animated.View style={[styles.knob, knob]} />
    </Animated.View>
  );
};

/** Pulsing finger-tap ring centred on a button. */
const TapRing = ({ pulse }: { pulse: SharedValue<number> }): JSX.Element => {
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.55,
    transform: [{ scale: 0.85 + pulse.value * 0.3 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.tapRing, style]} />;
};

/** Pulsing highlight behind a Settings row. */
const RowPulse = ({ pulse }: { pulse: SharedValue<number> }): JSX.Element => {
  const style = useAnimatedStyle(() => ({ opacity: 0.12 + pulse.value * 0.22 }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: IOS.blue }, style]}
    />
  );
};

const styles = StyleSheet.create({
  wrap: { borderRadius: 16, paddingTop: 16, paddingBottom: 14, alignItems: 'center' },
  stage: { width: PHONE_W + GUTTER * 2, height: PHONE_H, alignItems: 'center' },
  phone: {
    width: PHONE_W,
    height: PHONE_H,
    borderRadius: 26,
    backgroundColor: IOS.frame,
    padding: BEZEL,
  },
  screen: { flex: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: IOS.cell },
  island: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    width: 36,
    height: 10,
    borderRadius: 5,
    backgroundColor: IOS.frame,
  },
  sideBtn: {
    position: 'absolute',
    left: GUTTER + PHONE_W - 1,
    top: SIDE_BTN_TOP,
    width: 4,
    height: SIDE_BTN_H,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  ripple: {
    position: 'absolute',
    left: GUTTER + PHONE_W + 1 - 17,
    top: SIDE_BTN_TOP + SIDE_BTN_H / 2 - 17,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: IOS.blue,
  },
  counter: {
    position: 'absolute',
    left: GUTTER + PHONE_W + 12,
    top: SIDE_BTN_TOP - 20,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9,
  },
  counterTx: { color: '#FFFFFF', fontSize: 11 },
  caption: {
    marginTop: 12,
    paddingHorizontal: 16,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    minHeight: 36,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  // exam mock
  skel: { backgroundColor: IOS.skeleton, borderRadius: 3 },
  skelOption: {
    height: 18,
    marginHorizontal: 10,
    marginTop: 8,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: IOS.skeleton,
  },
  // guided access bar
  gaBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 20,
    paddingBottom: 8,
    paddingHorizontal: 8,
    backgroundColor: IOS.groupBg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  gaSlot: { width: 34, justifyContent: 'center' },
  gaBtn: { fontSize: 8.5, fontWeight: '600' },
  gaTitle: { flex: 1, textAlign: 'center', fontSize: 8, fontWeight: '700', color: IOS.label },
  tapRing: {
    position: 'absolute',
    alignSelf: 'center',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: IOS.blue,
    backgroundColor: 'rgba(0,122,255,0.12)',
  },
  doneCard: {
    width: 88,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    alignItems: 'center',
    gap: 4,
  },
  doneTx: { fontSize: 8.5, fontWeight: '600', color: IOS.label, textAlign: 'center' },
  // passcode
  passTitle: { fontSize: 10, fontWeight: '600', color: IOS.label },
  passRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  passDot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: IOS.label },
  passHint: { marginTop: 14, fontSize: 7.5, color: IOS.gray, textAlign: 'center' },
  // settings
  navRow: { height: 16, paddingHorizontal: 8, justifyContent: 'center' },
  navBackSlot: { alignSelf: 'flex-start', justifyContent: 'center' },
  navBack: { fontSize: 8.5, color: IOS.blue },
  navTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: IOS.label,
    paddingHorizontal: 8,
    marginTop: 2,
    marginBottom: 8,
  },
  section: { fontSize: 6.5, color: IOS.gray, paddingHorizontal: 12, marginBottom: 3 },
  group: {
    marginHorizontal: 6,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: IOS.cell,
    width: SCREEN_W - 12,
  },
  cell: {
    height: 26,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cellSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: IOS.sep },
  cellTx: { flex: 1, fontSize: 8.5, color: IOS.label },
  chev: { fontSize: 11, color: IOS.gray },
  toggle: { width: 24, height: 14, borderRadius: 7, padding: 2 },
  knob: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF' },
});
