// Shared primitives transcribed 1:1 from the prototype CSS (.btn/.pill/.chip/.card/
// .label + the 135° gradient fill). Every tappable uses @core Touchable for press
// feedback. RN has no CSS gradient, so gradients are painted with react-native-svg.
import { useId, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { C, F, lh } from '../theme';
import { Icon, type IconName } from './Icon';

/** A linear-gradient fill absolutely filling its parent. Default direction is 135°
 *  (top-left → bottom-right); pass `to` for other angles (camera tiles use ~160°).
 *  Measures its own box via onLayout and paints in USER-SPACE px — react-native-svg
 *  percentage dims are unreliable without an explicit Svg width/height (the proven
 *  pattern; matches @modules/dashboard's GradientFill). */
export const GradientFill = ({
  stops,
  to = [1, 1],
}: {
  stops: { offset: number; color: string }[];
  to?: [number, number];
}): JSX.Element => {
  const id = useId();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size.w > 0 && size.h > 0 ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2={to[0]} y2={to[1]}>
              {stops.map((s, i) => (
                <Stop key={i} offset={s.offset} stopColor={s.color} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
};

/** The 160° dark tint behind camera tiles (`linear-gradient(160deg,#2a2730,#171419)`). */
export const CameraGradient = (): JSX.Element => (
  <GradientFill
    to={[0.34, 0.94]}
    stops={[
      { offset: 0, color: '#2a2730' },
      { offset: 1, color: '#171419' },
    ]}
  />
);

/** The soft lavender radial glow behind the silhouette icon
 *  (`radial-gradient(circle at 50% 40%,rgba(179,143,196,.45),rgba(179,143,196,0))`).
 *  Uses stopOpacity (react-native-svg ignores the alpha inside an rgba stopColor →
 *  renders a solid square) + userSpaceOnUse px so it fades to transparent = a soft circle. */
export const RadialGlow = ({ size = 84 }: { size?: number }): JSX.Element => {
  const id = useId();
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Defs>
        <RadialGradient
          id={id}
          cx={size / 2}
          cy={size * 0.4}
          r={size / 2}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#B38FC4" stopOpacity={0.45} />
          <Stop offset="1" stopColor="#B38FC4" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {/* Paint into a Circle (not a Rect) so the glow is perfectly round — mirrors the
          prototype's `border-radius` on the .silh disc. */}
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
};

/** .pill.plum — small rounded status pill. */
export const Pill = ({
  label,
  style,
  textStyle,
}: {
  label: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}): JSX.Element => (
  <View style={[s.pill, s.pillPlum, style]}>
    <Text style={[s.pillTx, { color: C.primaryInk }, textStyle]}>{label}</Text>
  </View>
);

/** .chip — muted rounded chip; `mono` swaps to the monospace font. */
export const Chip = ({
  label,
  mono,
  style,
  textStyle,
  left,
}: {
  label: string;
  mono?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  left?: ReactNode;
}): JSX.Element => (
  <View style={[s.chip, style]}>
    {left}
    <Text style={[s.chipTx, mono && { fontFamily: F.mono400 }, textStyle]}>{label}</Text>
  </View>
);

/** .card — white bordered surface. */
export const Card = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => <View style={[s.card, style]}>{children}</View>;

/** .label — mono uppercase micro-label. */
export const Label = ({
  children,
  style,
  left,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  left?: ReactNode;
}): JSX.Element =>
  left ? (
    <View style={s.labelRow}>
      {left}
      <Text style={[s.label, style]}>{children}</Text>
    </View>
  ) : (
    <Text style={[s.label, style]}>{children}</Text>
  );

/** .card-eyebrow — mono uppercase eyebrow above a card's content. */
export const CardEyebrow = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}): JSX.Element => <Text style={[s.cardEyebrow, style]}>{children}</Text>;

type BtnVariant = 'primary' | 'ghost';
type BtnSize = 'lg' | 'md' | 'sm';

const BTN_H: Record<BtnSize, number> = { lg: 48, md: 46, sm: 38 };
const BTN_FS: Record<BtnSize, number> = { lg: 15, md: 14, sm: 13 };

/** .btn — primary/ghost, lg/md/sm, optional leading/trailing icons. `tone` recolors
 *  a ghost button's text + border + icons (e.g. the danger-red actions). */
export const Btn = ({
  label,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  tone,
  iconColor: iconColorProp,
  onPress,
  disabled,
  style,
  textStyle,
}: {
  label: string;
  variant?: BtnVariant;
  size?: BtnSize;
  leftIcon?: IconName;
  rightIcon?: IconName;
  tone?: string;
  /** Override icon color independently of the text color (e.g. a primary play glyph on a ghost button). */
  iconColor?: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}): JSX.Element => {
  const iconColor = iconColorProp ?? (variant === 'primary' ? '#fff' : (tone ?? C.ink));
  const txColor = variant === 'primary' ? '#fff' : (tone ?? C.ink);
  const fs = BTN_FS[size];
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      style={[
        s.btn,
        { height: BTN_H[size] },
        variant === 'primary' ? s.btnPrimary : s.btnGhost,
        tone && variant === 'ghost' ? { borderColor: tone } : null,
        style,
      ]}
    >
      {leftIcon ? <Icon name={leftIcon} size={fs} color={iconColor} /> : null}
      <Text style={[s.btnTx, { fontSize: fs, color: txColor }, textStyle]}>{label}</Text>
      {rightIcon ? <Icon name={rightIcon} size={fs} color={iconColor} /> : null}
    </Touchable>
  );
};

const s = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 11,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  pillPlum: { backgroundColor: C.primarySoft },
  pillTx: { fontFamily: F.sans600, fontSize: 11.5, lineHeight: lh(11.5, 1.4) },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: C.surfaceAlt,
    alignSelf: 'flex-start',
  },
  chipTx: { fontFamily: F.sans600, fontSize: 11, color: C.muted },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: {
    fontFamily: F.mono700,
    fontSize: 10.5,
    color: C.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardEyebrow: {
    fontFamily: F.mono700,
    fontSize: 10.5,
    color: C.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 12,
    width: '100%',
  },
  btnPrimary: { backgroundColor: C.primary },
  btnGhost: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  btnTx: { fontFamily: F.sans600 },
});
