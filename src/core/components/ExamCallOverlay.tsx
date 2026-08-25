// Phone-call overlay for exam answering screens — shared by objective / adaptive / subjective (and
// any SEB-integrated flow) so the copy + behaviour are identical everywhere. Two variants:
//   • 'ringing'  — an incoming call is ringing (usually auto-declined on Android). Dismissible via
//                  the "Continue exam" button; the ring keeps going in the background and ends
//                  silently. No penalty.
//   • 'answered' — the call was actually answered (misuse path when auto-decline didn't happen).
//                  NOT dismissible (no button); clears only when the call is disconnected. The host
//                  screen records this as proctoring and counts it toward the tab-switch threshold.
// A plain absolute-fill overlay (never a native Modal — see CLAUDE.md); the host gates it behind a
// faculty-pause etc. The timer keeps running underneath in both variants.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

export type ExamCallPhase = 'ringing' | 'answered';

const PhoneIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path
      d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const COPY: Record<ExamCallPhase, { title: string; body: string }> = {
  ringing: {
    title: 'Incoming call',
    body: 'During the exam you cannot answer or decline a call — either one ends your attempt. Let it ring, tap Continue exam to keep going. Your timer is still running.',
  },
  answered: {
    title: 'Call answered',
    body: 'During the exam you cannot answer or decline a call — either one ends your attempt. Disconnect the call to keep going. Your timer is still running.',
  },
};

interface ExamCallOverlayProps {
  phase: ExamCallPhase;
  /** Dismiss handler for the 'ringing' variant only (the "Continue exam" button). Omit → no button
   *  (the 'answered' variant is never dismissible). */
  onContinue?: () => void;
}

export const ExamCallOverlay = ({ phase, onContinue }: ExamCallOverlayProps): JSX.Element => {
  const { colors, typography } = useTheme();
  const c = COPY[phase];
  const showButton = phase === 'ringing' && !!onContinue;
  return (
    <View style={styles.overlay}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={[styles.icon, { backgroundColor: colors.warning + '1A' }]}>
          <PhoneIcon color={colors.warning} />
        </View>
        <Text style={[styles.title, { color: colors.text, fontFamily: typography.fontFamilyBold }]}>
          {c.title}
        </Text>
        <Text style={[styles.sub, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
          {c.body}
        </Text>
        {showButton ? (
          <Touchable
            accessibilityLabel="Continue exam"
            onPress={onContinue}
            style={[styles.btn, { backgroundColor: colors.primary }]}
          >
            <Text
              style={[
                styles.btnText,
                { color: colors.onPrimary, fontFamily: typography.fontFamilyBold },
              ]}
            >
              Continue exam
            </Text>
          </Touchable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80,
    backgroundColor: 'rgba(18,16,14,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    borderRadius: 18,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 19, textAlign: 'center' },
  sub: { fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  btn: {
    marginTop: 20,
    height: 46,
    alignSelf: 'stretch',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 14.5 },
});
