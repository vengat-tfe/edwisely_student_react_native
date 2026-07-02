// Shared bits for the Around You flow — the serif PageHeader and the gradient
// Avatar. 1:1 with the prototype (Avatar = a 135° linear-gradient circle with
// white bold initials; RN has no CSS gradient so we paint it with react-native-svg).
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T } from './theme';

export function PageHeader({
  title,
  subtitle,
  onBack,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /** Safe-area top inset — the bar is transparent (edge-to-edge), so the header must
   *  pad below it. Added on top of the base 14px. */
  topInset?: number;
}): JSX.Element {
  return (
    <View style={[styles.header, { paddingTop: 14 + topInset }]}>
      <Touchable onPress={onBack} style={styles.backBtn}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
      <View style={styles.headerText}>
        <Text style={styles.hTitle}>{title}</Text>
        {subtitle ? <Text style={styles.hSub}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

export function Avatar({
  initials,
  size = 34,
  from,
  to,
  style,
}: {
  initials: string;
  size?: number;
  /** gradient start colour (top-left) */
  from: string;
  /** gradient end colour (bottom-right) */
  to: string;
  style?: StyleProp<ViewStyle>;
}): JSX.Element {
  // 135° = top-left → bottom-right in objectBoundingBox units.
  const gid = `ag-${from.replace('#', '')}-${to.replace('#', '')}`;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${gid})`} />
      </Svg>
      <View style={styles.avatarLabel}>
        <Text style={{ color: '#fff', fontFamily: FONTS.sansBold, fontSize: size * 0.38 }}>
          {initials}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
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
  hTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    letterSpacing: -0.4,
    lineHeight: 25,
    color: T.ink,
  },
  hSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  avatarLabel: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
