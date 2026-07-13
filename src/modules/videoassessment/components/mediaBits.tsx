// Small camera-tile bits shared by the practice clip, the record camera box and the
// fullscreen views. These reproduce the prototype's live motion: the audio waveform
// wiggles, the mic meter bounces, the REC dot blinks, and spinners rotate — driven by
// RN Animated (native driver where possible) so they match the HTML 1:1.
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from './Icon';
import { vs } from './styles';
import { RadialGlow } from './ui';

/** One waveform bar — scaleY oscillates 0.16 ↔ 0.85 (CSS `@keyframes w`), staggered
 *  by column so the row ripples. scaleY (native driver) keeps 30 bars smooth. */
const WaveBar = ({ index }: { index: number }): JSX.Element => {
  const v = useRef(new Animated.Value(0.16)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 0.85,
          duration: 550,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0.16,
          duration: 550,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const t = setTimeout(() => loop.start(), (index % 7) * 120);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [v, index]);
  return <Animated.View style={[vs.waveBar, { height: 24, transform: [{ scaleY: v }] }]} />;
};

/** `.wave` — a row of translucent bars shaped like a live audio waveform. */
export const Waveform = ({ bars = 30 }: { bars?: number }): JSX.Element => (
  <View style={vs.wave}>
    {Array.from({ length: bars }).map((_, i) => (
      <WaveBar key={i} index={i} />
    ))}
  </View>
);

/** One mic-meter bar — scaleY 0.3 ↔ 1 anchored at the bottom (CSS `@keyframes mm`). */
const MicBar = ({ index }: { index: number }): JSX.Element => {
  const v = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: 450,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0.3,
          duration: 450,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const t = setTimeout(() => loop.start(), index * 80);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [v, index]);
  return (
    <Animated.View
      style={[vs.mmBar, { height: 16, transformOrigin: 'bottom', transform: [{ scaleY: v }] }]}
    />
  );
};

/** `.mm` — the 7-bar mic level meter, bouncing. */
export const MicMeter = (): JSX.Element => (
  <View style={vs.mm}>
    {Array.from({ length: 7 }).map((_, b) => (
      <MicBar key={b} index={b} />
    ))}
  </View>
);

/** Continuously rotates its children (CSS `.spin`). Use for the saving ring + the
 *  readiness "checking" refresh icon. */
export const Spin = ({
  children,
  duration = 1000,
}: {
  children: ReactNode;
  duration?: number;
}): JSX.Element => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [v, duration]);
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
};

/** `.silh` — the soft lavender glow with a user silhouette icon; the glow gently
 *  breathes so the recording camera feels live. */
export const SilhGlow = ({
  iconSize = 42,
  iconColor = 'rgba(255,255,255,0.7)',
}: {
  iconSize?: number;
  iconColor?: string;
}): JSX.Element => {
  // Breathe via OPACITY, not scale — the prototype glow is a fixed-size 84px disc, so
  // scaling it would drift/resize it away from the prototype. Opacity keeps it exactly
  // centred and sized while still feeling live.
  const glow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 0.55,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow]);
  return (
    <View style={vs.silh}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { alignItems: 'center', justifyContent: 'center', opacity: glow },
        ]}
      >
        <RadialGlow size={84} />
      </Animated.View>
      <Icon name="user" size={iconSize} color={iconColor} />
    </View>
  );
};

/** `.frameguide` — dashed inset frame inside the record camera box. */
export const FrameGuide = (): JSX.Element => <View style={vs.frameguide} />;

/** `.pill-dark` — translucent black rounded pill with optional leading icon. */
export const DarkPill = ({
  label,
  icon,
  iconColor = '#fff',
  iconSize = 12,
  style,
  children,
}: {
  label?: string;
  icon?: IconName;
  iconColor?: string;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}): JSX.Element => (
  <View style={[vs.pillDark, style]}>
    {icon ? <Icon name={icon} size={iconSize} color={iconColor} /> : null}
    {children}
    {label ? <Text style={vs.pillDarkTx}>{label}</Text> : null}
  </View>
);

/** `.recdot` — the blinking record dot (opacity pulses 1 ↔ 0.3, CSS `@keyframes blink`). */
export const RecDot = ({ color = '#fff' }: { color?: string }): JSX.Element => {
  const op = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(op, {
          toValue: 0.3,
          duration: 500,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(op, {
          toValue: 1,
          duration: 500,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [op]);
  return <Animated.View style={[vs.recdot, { backgroundColor: color, opacity: op }]} />;
};

/** `.rec-badge` — top-left "REC 00:12" badge with the blinking dot. */
export const RecBadge = ({
  label,
  dotColor = '#fff',
}: {
  label: string;
  dotColor?: string;
}): JSX.Element => (
  <View style={vs.recBadge}>
    <RecDot color={dotColor} />
    <Text style={vs.recBadgeTx}>{label}</Text>
  </View>
);
