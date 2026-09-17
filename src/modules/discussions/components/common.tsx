// Small shared primitives for the Discussions screens. Every <Text> here sets an
// explicit fontFamily — no Android default-font fallback anywhere (project rule).
import { useId } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, T, type Tone } from '../theme';

/** A circular avatar with the prototype's 135° tone gradient and white initials. */
export const GradientAvatar = ({
  initials,
  size = 36,
  tone,
  style,
}: {
  initials: string;
  size?: number;
  tone: Tone;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const gid = useId();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={tone.solid} />
            <Stop offset="1" stopColor={tone.ink} />
          </LinearGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${gid})`} />
      </Svg>
      {/* Scale the label to its LENGTH, not just the circle: two initials ("ED") and the
          three-letter self label ("YOU") share the same diameter, so a fixed ratio makes the
          longer one crowd the edges and read as heavier than its neighbours. */}
      <Text
        numberOfLines={1}
        style={{
          color: '#FFFFFF',
          fontSize: size * (initials.length > 2 ? 0.29 : 0.38),
          fontFamily: FONTS.sansBold,
        }}
      >
        {initials}
      </Text>
    </View>
  );
};

/** The list-screen header: back button + serif title + optional subtitle. */
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  topInset,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  topInset: number;
}): JSX.Element => (
  <View style={[styles.header, { paddingTop: topInset + 14 }]}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.headerBtn}>
      <Icon.chevronLeft size={17} color={T.muted} />
    </Touchable>
    <View style={styles.headerText}>
      <Text style={styles.headerTitle}>{title}</Text>
      {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
    </View>
  </View>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    letterSpacing: -0.4,
    lineHeight: Math.round(23 * 1.1),
    color: T.ink,
  },
  headerSubtitle: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    marginTop: 2,
    lineHeight: Math.round(11.5 * 1.35),
  },
});
