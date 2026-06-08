// Shared presentational pieces for the login + password-reset screens.
// Styling mirrors the prototype (Student_Mobile_Login_Flow.html) 1:1.
import { forwardRef } from 'react';
import {
  ActivityIndicator,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
  TextInput,
  type TextInputKeyPressEventData,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, HERO_GRADIENT, inkOn, ST, T, TONE } from '../theme';

/** Six points of a flat-top hexagon (prototype clipPath) inside box (bx,by,w,h). */
export const hexPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + 1.0 * w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

/**
 * Plum hero background: a 135° three-stop gradient + a decorative hexagon, drawn
 * with react-native-svg at MEASURED pixel size (percentage sizes don't resolve
 * reliably on Android). Pass the hero's measured width/height (onLayout).
 */
export const HeroBg = ({
  width,
  height,
}: {
  width: number;
  height: number;
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="0.5" stopColor={HERO_GRADIENT[1]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#hero)" />
      {/* Decorative hexagon, top-right (clipped to the hero bounds). */}
      <Polygon points={hexPoints(width - 110, -26, 130, 130)} fill="rgba(255,255,255,0.1)" />
    </Svg>
  );
};

/** Solid plum CTA. Optional trailing arrow. */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  arrow,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  arrow?: boolean;
}): JSX.Element => {
  const fg = inkOn(TONE.solid);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      scale={0.98}
      style={[styles.primaryBtn, { opacity: disabled || loading ? 0.6 : 1 }]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          <Text style={[styles.primaryLabel, { color: fg }]}>{label}</Text>
          {arrow ? <Icon.arrowRight size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

/** Label + content block (label sits above the field). */
export const Field = ({
  label,
  children,
  right,
}: {
  label: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}): JSX.Element => (
  <View>
    <View style={styles.labelRow}>
      <Text style={styles.label}>{label}</Text>
      {right}
    </View>
    {children}
  </View>
);

/** Styled text input matching the prototype `field` style. */
export const TextField = forwardRef<TextInput, React.ComponentProps<typeof TextInput>>(
  ({ style, ...props }, ref) => (
    // Spread props FIRST, then apply style last so a caller's `style` MERGES with
    // (never clobbers) the base field style — the bg/border live in styles.input.
    <TextInput
      ref={ref}
      placeholderTextColor={T.mutedSoft}
      {...props}
      style={[styles.input, style]}
    />
  ),
);
TextField.displayName = 'TextField';

/** A 6-cell OTP entry row with auto-advance + backspace-to-previous. */
export const OtpRow = ({
  value,
  onChange,
  refs,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  refs: React.MutableRefObject<(TextInput | null)[]>;
}): JSX.Element => {
  const setDigit = (i: number, v: string): void => {
    if (!/^\d?$/.test(v)) return;
    const next = [...value];
    next[i] = v;
    onChange(next);
    if (v && i < 5) refs.current[i + 1]?.focus();
  };
  const onKey = (i: number, e: NativeSyntheticEvent<TextInputKeyPressEventData>): void => {
    if (e.nativeEvent.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus();
  };
  return (
    <View style={styles.otpRow}>
      {value.map((d, i) => (
        <TextInput
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={d}
          onChangeText={(v) => setDigit(i, v.slice(-1))}
          onKeyPress={(e) => onKey(i, e)}
          keyboardType="number-pad"
          maxLength={1}
          style={[styles.otpCell, { borderColor: d ? TONE.solid : T.line }]}
        />
      ))}
    </View>
  );
};

/** Inline status row (danger / success / info). */
export const AlertRow = ({
  kind,
  children,
}: {
  kind: 'danger' | 'success';
  children: React.ReactNode;
}): JSX.Element => {
  const danger = kind === 'danger';
  return (
    <View
      style={[
        styles.alert,
        {
          backgroundColor: danger ? '#FBE7E2' : ST.successSoft,
          borderColor: danger ? '#D83A2A33' : '#1A946244',
        },
      ]}
    >
      {danger ? (
        <Icon.bell size={14} color={ST.danger} />
      ) : (
        <Icon.check size={14} color={ST.success} />
      )}
      <Text style={[styles.alertText, { color: danger ? ST.danger : T.ink }]}>{children}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  primaryBtn: {
    height: 46,
    borderRadius: 11,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 6,
  },
  label: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.muted },
  input: {
    width: '100%',
    height: 46,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 11,
    paddingHorizontal: 14,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: T.ink,
    backgroundColor: T.surface,
  },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between' },
  otpCell: {
    width: 46,
    height: 52,
    textAlign: 'center',
    fontSize: 20,
    fontFamily: FONTS.monoBold,
    fontWeight: '700',
    borderWidth: 1.5,
    borderRadius: 11,
    color: T.ink,
    backgroundColor: T.surface,
  },
  alert: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  alertText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18 },
});
