// Guided Access exit instructions — shown on an assessment's Submitted / receipt screen (iOS only)
// when the device is STILL locked in Guided Access after the exam. Students often don't know how to
// turn it off, so this spells it out above the "Back to assessments" button. Shared by every
// SEB-integrated flow (objective / adaptive / subjective / coding / curiosity) so the copy is
// identical. Renders nothing on Android (no Guided Access) or when Guided Access isn't active.
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { isGuidedAccessActive } from 'react-native-exam-guard';

import { useTheme } from '@core/theme';

/** Lock glyph (Lucide lock), stroked in the theme's warning color. */
const LockIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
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

const TITLE = 'Turn off Guided Access';
const MESSAGE =
  'Your device is still locked in Guided Access. To exit: triple-click the side button (or the Home ' +
  'button on older iPhones), then tap End. Enter your Guided Access passcode or use Face ID / Touch ID ' +
  'if prompted.';

export const GuidedAccessExitNote = (): JSX.Element | null => {
  const { colors, typography } = useTheme();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    let alive = true;
    void isGuidedAccessActive()
      .then((active) => {
        if (alive) setShow(active);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!show) return null;
  const bg = colors.warning + '14'; // ~8% tint
  const border = colors.warning + '3D'; // ~24%
  return (
    <View style={[styles.card, { backgroundColor: bg, borderColor: border }]}>
      <LockIcon color={colors.warning} />
      <View style={styles.textCol}>
        <Text style={[styles.title, { color: colors.text, fontFamily: typography.fontFamilyBold }]}>
          {TITLE}
        </Text>
        <Text style={[styles.msg, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
          {MESSAGE}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  textCol: { flex: 1, minWidth: 0 },
  title: { fontSize: 13.5, lineHeight: 19 },
  msg: { fontSize: 12, lineHeight: 17, marginTop: 3 },
});
