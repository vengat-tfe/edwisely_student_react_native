// Faculty-ended notice — the red banner shown on an assessment's Submitted / receipt screen when
// the faculty ended the exam or removed the student over realtime. Shared by objective / adaptive /
// subjective / coding so the copy + look are identical everywhere. The red is derived from the
// theme's `error` token (soft tint bg + mid-alpha border) so it adapts to light/dark + brand.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useTheme } from '@core/theme';

/** Which realtime event brought the student here — changes the sub-message only. */
export type FacultyEndedVariant = 'removed' | 'ended';

interface FacultyEndedNoticeProps {
  /** 'removed' = only this student was removed; 'ended' = the whole session was ended. */
  variant: FacultyEndedVariant;
  /** Override the bold heading (defaults to the shared "ended by the faculty" line). */
  title?: string;
  /** Override the sub-message (defaults to the variant's copy). */
  message?: string;
}

const DEFAULT_TITLE = 'Your exam has been ended by the faculty';
const DEFAULT_MESSAGE: Record<FacultyEndedVariant, string> = {
  removed:
    'You were removed from this exam session. Please coordinate with your faculty for further information.',
  ended:
    'Your faculty ended this session for everyone. Please coordinate with your faculty for further information.',
};

/** Person-with-an-x glyph (Lucide user-x), stroked in the theme's error color. */
const UserXIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path
      d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Circle cx={9} cy={7} r={4} stroke={color} strokeWidth={2} />
    <Line x1={17} y1={8} x2={22} y2={13} stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Line x1={22} y1={8} x2={17} y2={13} stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export const FacultyEndedNotice = ({
  variant,
  title,
  message,
}: FacultyEndedNoticeProps): JSX.Element => {
  const { colors, typography } = useTheme();
  const bg = colors.error + '12'; // ~7% tint
  const border = colors.error + '3D'; // ~24%
  return (
    <View style={[styles.card, { backgroundColor: bg, borderColor: border }]}>
      <UserXIcon color={colors.error} />
      <View style={styles.textCol}>
        <Text style={[styles.title, { color: colors.text, fontFamily: typography.fontFamilyBold }]}>
          {title ?? DEFAULT_TITLE}
        </Text>
        <Text style={[styles.msg, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
          {message ?? DEFAULT_MESSAGE[variant]}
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
