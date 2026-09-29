// Shared presentational pieces for the Live Interactive Teaching module
// (1:1 with the prototype). Cross-platform: pure RN + react-native-svg, no
// platform-only APIs. Every <Text> sets an explicit FONTS.* family.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, ST, T, type Tone } from './theme';

/** mm:ss for the host countdown (clamps negatives to 0). */
export const mmss = (t: number): string =>
  `${Math.floor(Math.max(0, t) / 60)}:${String(Math.max(0, t) % 60).padStart(2, '0')}`;

/* ── 135° gradient fill (RN has no CSS gradient) — measures its own box then
   paints a pixel-exact top-left → bottom-right gradient rect. ── */
export const GradientFill = ({ from, to }: { from: string; to: string }): JSX.Element => {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gid = `lit-gf-${from.replace('#', '')}-${to.replace('#', '')}`;
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={box.w}
              y2={box.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
    </View>
  );
};

/** Vertical page wash: a soft tint at the top fading to the page bg by ~55%
    (prototype `linear-gradient(180deg, soft 0%, bg 55%)`). */
export const ScreenWash = ({ soft, bg = T.bg }: { soft: string; bg?: string }): JSX.Element => {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gid = `lit-wash-${soft.replace('#', '')}`;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2={box.h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={soft} />
              <Stop offset="0.55" stopColor={bg} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
    </View>
  );
};

/** Faint hexagon watermark used in the prototype's headers. */
const HexDecor = ({
  size,
  top,
  right,
  rotate = '12deg',
  opacity = 0.1,
}: {
  size: number;
  top: number;
  right: number;
  rotate?: string;
  opacity?: number;
}): JSX.Element => {
  const pts = `${size * 0.25},${size * 0.04} ${size * 0.75},${size * 0.04} ${size},${size * 0.5} ${size * 0.75},${size * 0.96} ${size * 0.25},${size * 0.96} 0,${size * 0.5}`;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top,
        right,
        width: size,
        height: size,
        transform: [{ rotate }],
      }}
    >
      <Svg width={size} height={size}>
        <Polygon points={pts} fill={`rgba(255,255,255,${opacity})`} />
      </Svg>
    </View>
  );
};

/* ── Pulsing dot / ring (prototype's `pulse-dot` keyframes) ── */
export const PulseDot = ({ size = 7, color }: { size?: number; color: string }): JSX.Element => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
      }}
    />
  );
};

/** Big lobby badge: an outward-pulsing halo behind a gradient icon disc. */
export const LobbyBadge = ({ tone, icon }: { tone: Tone; icon: 'check' | 'bulb' }): JSX.Element => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  const Glyph = icon === 'bulb' ? Icon.bulb : Icon.check;
  return (
    <View style={{ width: 74, height: 74, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: 74,
          height: 74,
          borderRadius: 37,
          backgroundColor: `${tone.solid}22`,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] }) }],
        }}
      />
      <View style={styles.lobbyInner}>
        <GradientFill from={tone.solid} to={tone.ink} />
        <Glyph size={26} color="#fff" />
      </View>
    </View>
  );
};

/* ── Page header (gradient, white) ── */
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  tone,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  tone: Tone;
  right?: ReactNode;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <GradientFill from={tone.solid} to={tone.ink} />
      <HexDecor size={130} top={-34} right={-18} />
      <View style={styles.headerRow}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
          <Icon.chevronLeft size={17} color="#fff" />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
};

/* ── Pill / chip ── */
export const Pill = ({
  children,
  color = T.muted,
  bg = T.surfaceAlt,
  icon,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  icon?: ReactNode;
}): JSX.Element => (
  <View style={[styles.pill, { backgroundColor: bg }]}>
    {icon}
    <Text style={[styles.pillText, { color }]}>{children}</Text>
  </View>
);

/* ── Solid CTA (prototype `primaryBtn`) ── */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  tone,
  trailingIcon,
  height = 46,
  fontSize = 14.5,
  fullWidth = true,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone: Tone;
  trailingIcon?: boolean;
  height?: number;
  fontSize?: number;
  fullWidth?: boolean;
  style?: object;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        {
          backgroundColor: tone.solid,
          height,
          shadowColor: tone.solid,
          opacity: disabled ? 0.45 : 1,
          alignSelf: fullWidth ? 'stretch' : 'center',
          paddingHorizontal: fullWidth ? 16 : 22,
        },
        style,
      ]}
    >
      <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
      {trailingIcon ? <Icon.arrowRight size={15} color={fg} /> : null}
    </Touchable>
  );
};

/* ── Progress ring (results score hero) ── */
export const Ring = ({
  value,
  size = 64,
  stroke = 7,
  color,
  track = 'rgba(0,0,0,0.08)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  track?: string;
  children?: ReactNode;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, value) / 100) * c;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
};

/* ── Horizontal bar ── */
export const Bar = ({
  pct,
  color,
  height = 8,
  track = T.surfaceAlt,
}: {
  pct: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View style={{ height, backgroundColor: track, borderRadius: 999, overflow: 'hidden' }}>
    <View
      style={{
        width: `${Math.min(100, pct)}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: 999,
      }}
    />
  </View>
);

/* ── Results tab bar ── */
export interface TabDef {
  k: string;
  label: string;
  count?: number;
}
export const Tabs = ({
  tabs,
  active,
  onChange,
  tone,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (k: string) => void;
  tone: Tone;
}): JSX.Element => (
  <View style={styles.tabsWrap}>
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabsRow}
    >
      {tabs.map((t) => {
        const on = active === t.k;
        return (
          <Touchable
            key={t.k}
            accessibilityLabel={t.label}
            onPress={() => onChange(t.k)}
            style={[styles.tab, { borderBottomColor: on ? tone.solid : 'transparent' }]}
          >
            <Text
              style={{
                fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                fontSize: 13,
                color: on ? tone.ink : T.muted,
              }}
            >
              {t.label}
            </Text>
            {typeof t.count === 'number' ? (
              <View style={[styles.tabCount, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}>
                <Text
                  style={[styles.tabCountText, { color: on ? inkOn(tone.solid) : T.mutedSoft }]}
                >
                  {t.count}
                </Text>
              </View>
            ) : null}
          </Touchable>
        );
      })}
    </ScrollView>
  </View>
);

/* ── Live header: "LIVE · Question x of y" + countdown pill + segment dots ── */
export const LiveProgressBar = ({
  qIdx,
  total,
  timeLeft,
  tone,
}: {
  qIdx: number;
  total: number;
  timeLeft: number;
  tone: Tone;
}): JSX.Element => {
  const urgent = timeLeft <= 5;
  return (
    <View style={styles.liveBar}>
      <View style={styles.liveTop}>
        <View style={styles.row5}>
          <PulseDot size={6} color="#D83A2A" />
          <Text style={styles.liveLabel}>
            LIVE · Question {qIdx + 1} of {total}
          </Text>
        </View>
        <View
          style={[
            styles.timerPill,
            {
              backgroundColor: urgent ? '#D83A2A' : tone.soft,
              borderColor: urgent ? '#D83A2A' : `${tone.solid}44`,
            },
          ]}
        >
          <Icon.clock size={13} color={urgent ? '#fff' : tone.solid} />
          <Text style={[styles.timerText, { color: urgent ? '#fff' : tone.ink }]}>
            {mmss(timeLeft)}
          </Text>
        </View>
      </View>
      <View style={styles.segRow}>
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 999,
              backgroundColor:
                i < qIdx ? tone.solid : i === qIdx ? `${tone.solid}99` : T.surfaceAlt,
            }}
          />
        ))}
      </View>
    </View>
  );
};

/* ── "Faculty is moving on…" interstitial ── */
export const MovingOn = ({
  faculty,
  nextNum,
  total,
  tone,
}: {
  faculty: string;
  nextNum: number;
  total: number;
  tone: Tone;
}): JSX.Element => (
  <View style={styles.centerFill}>
    <View
      style={{
        width: 54,
        height: 54,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
      }}
    >
      <PulseDot size={54} color={`${tone.solid}22`} />
      <View style={[styles.movingInner, { position: 'absolute' }]}>
        <GradientFill from={tone.solid} to={tone.ink} />
        <Icon.arrowRight size={20} color="#fff" />
      </View>
    </View>
    <Text style={styles.movingTitle}>{faculty} is moving on…</Text>
    <Text style={styles.movingSub}>
      Question {nextNum} of {total} coming up
    </Text>
  </View>
);

/* ── Leave-confirmation bottom sheet (shown when the student backs out of an ACTIVE live
   session). Same pattern as the assessments' objective exam exit sheet: dimmed backdrop +
   bottom sheet with a danger icon, warning copy, "Leave" (danger) + "Stay" actions. ── */
export const LeaveLiveSheet = ({
  visible,
  title,
  message,
  leaveLabel = 'Leave',
  onLeave,
  onStay,
}: {
  visible: boolean;
  title: string;
  message: string;
  leaveLabel?: string;
  onLeave: () => void;
  onStay: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <>
      <Touchable accessibilityLabel="Dismiss" onPress={onStay} style={styles.sheetBackdrop}>
        <View />
      </Touchable>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 22 }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetExitIcon}>
          <Icon.x size={20} color={ST.danger} />
        </View>
        <Text style={styles.sheetTitle}>{title}</Text>
        <Text style={styles.sheetSub}>{message}</Text>
        <View style={{ gap: 9, marginTop: 18 }}>
          <Touchable accessibilityLabel={leaveLabel} onPress={onLeave} style={styles.sheetLeaveBtn}>
            <Text style={styles.sheetLeaveText}>{leaveLabel}</Text>
          </Touchable>
          <Touchable accessibilityLabel="Stay" onPress={onStay} style={styles.sheetStayBtn}>
            <Text style={styles.sheetStayText}>Stay</Text>
          </Touchable>
        </View>
      </View>
    </>
  );
};

/* ── QR join — tap the card to open the camera scanner (fires `onScan`). ── */
const QR_ON = [
  0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 18, 20, 21, 24, 26, 28, 30, 33, 35, 36, 37, 38, 42, 44, 46,
  48,
];
export const QrPlaceholder = ({ onScan }: { onScan: () => void }): JSX.Element => (
  <Touchable accessibilityLabel="Scan QR" onPress={onScan} style={styles.qrCard}>
    <View style={styles.qrGrid}>
      {Array.from({ length: 49 }).map((_, i) => {
        const on = QR_ON.includes(i) || i % 3 === 0;
        return (
          <View
            key={i}
            style={{
              width: 11,
              height: 11,
              borderRadius: 1,
              backgroundColor: on ? T.ink : 'transparent',
            }}
          />
        );
      })}
    </View>
    <View style={styles.qrHint}>
      <Text style={styles.qrHintText}>Tap to scan QR</Text>
    </View>
  </Touchable>
);

/* ── Join-by-code panel (shared by the generic join + cold survey/lesson entry) ── */
export const JoinPanel = ({
  tone,
  icon,
  title,
  desc,
  submitLabel,
  onScan,
  onJoin,
}: {
  tone: Tone;
  icon: 'chat' | 'bulb';
  title: string;
  desc: string;
  submitLabel: string;
  onScan: () => void;
  onJoin: (code: string) => void;
}): JSX.Element => {
  const [code, setCode] = useState('');
  const Glyph = icon === 'bulb' ? Icon.bulb : Icon.chat;
  // Join codes are the full 8 characters (`xxxx0000`); the button stays disabled until all 8 are
  // entered — matching the required join-code length (LIT-S-001). The input is capped at 8, so this
  // is effectively "exactly 8".
  const canJoin = code.trim().length === 8;
  return (
    <View style={styles.joinWrap}>
      <View style={styles.joinIcon}>
        <GradientFill from={tone.solid} to={tone.ink} />
        <Glyph size={24} color="#fff" />
      </View>
      <Text style={styles.joinTitle}>{title}</Text>
      <Text style={styles.joinDesc}>{desc}</Text>

      <QrPlaceholder onScan={onScan} />

      <View style={styles.orRow}>
        <View style={styles.orLine} />
        <Text style={styles.orText}>OR</Text>
        <View style={styles.orLine} />
      </View>

      {/* Centered placeholder rendered BEHIND a transparent input: it stays
          visible until the user types, while the empty centered field keeps the
          caret in the CENTRE (a native placeholder on a centered input parks the
          iOS caret at the edge). */}
      <View style={[styles.codeWrap, { borderColor: code ? tone.solid : T.line }]}>
        {!code ? (
          <View pointerEvents="none" style={styles.codePlaceholderWrap}>
            <Text style={styles.codePlaceholder}>ENTER CODE</Text>
          </View>
        ) : null}
        <TextInput
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters"
          maxLength={8}
          style={styles.codeInput}
        />
      </View>
      <Text style={styles.codeHint}>
        Codes are 8 digits, like <Text style={{ fontFamily: FONTS.mono }}>48291735</Text>
      </Text>

      <PrimaryButton
        label={submitLabel}
        tone={tone}
        trailingIcon
        disabled={!canJoin}
        onPress={() => onJoin(code)}
        height={46}
        style={{ marginTop: 18, maxWidth: 240, width: '100%', alignSelf: 'center' }}
      />
    </View>
  );
};

/* ── Mid-assessment clock guard — replaces the question when the device date was moved to the PAST.
   Blocks answering until the student fixes their clock and taps retry (the timer can't be trusted). ── */
export const ClockErrorBlock = ({
  onRetry,
  tone,
}: {
  onRetry: () => void;
  tone: Tone;
}): JSX.Element => (
  <View style={styles.clockBox}>
    <View style={styles.clockIcon}>
      <Icon.clock size={30} color={ST.danger} />
    </View>
    <Text style={styles.clockTitle}>Device time is incorrect</Text>
    <Text style={styles.clockDesc}>
      Your device clock doesn&apos;t match the correct time, so the live session can&apos;t stay in
      sync. Please set the correct date &amp; time on your device — turn on automatic date &amp;
      time — then tap below to continue.
    </Text>
    <PrimaryButton
      label="I've fixed the time"
      tone={tone}
      onPress={onRetry}
      height={46}
      style={{ marginTop: 22, maxWidth: 260, width: '100%', alignSelf: 'center' }}
    />
  </View>
);

const styles = StyleSheet.create({
  // mid-assessment clock guard
  clockBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  clockIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  clockTitle: { fontFamily: FONTS.serif, fontSize: 24, color: T.ink, textAlign: 'center' },
  clockDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 320,
  },
  // header
  header: { paddingHorizontal: 14, paddingBottom: 15, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: '#fff',
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  headerSub: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },
  // lobby
  lobbyInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // pill
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  pillText: { fontFamily: FONTS.monoMedium, fontSize: 11 },
  // primary button
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  // tabs
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: T.line, backgroundColor: T.surface },
  tabsRow: { flexDirection: 'row', gap: 2, paddingHorizontal: 10 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderBottomWidth: 2,
  },
  tabCount: { borderRadius: 999, paddingVertical: 1, paddingHorizontal: 6 },
  tabCountText: { fontFamily: FONTS.monoBold, fontSize: 9.5 },
  // live header
  liveBar: {
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 12,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  liveTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  row5: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveLabel: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.muted },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 54,
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  segRow: { flexDirection: 'row', gap: 4 },
  // moving-on interstitial
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  movingInner: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  movingTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  movingSub: { fontFamily: FONTS.mono, fontSize: 12, color: T.muted, marginTop: 4 },
  // qr
  qrCard: {
    marginTop: 20,
    width: 152,
    height: 152,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrGrid: {
    width: 95,
    height: 95,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  qrHint: { position: 'absolute', bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  qrHintText: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft },
  // join panel
  joinWrap: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30 },
  joinIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  joinTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, textAlign: 'center' },
  joinDesc: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    marginTop: 5,
    maxWidth: 268,
    lineHeight: 19,
    textAlign: 'center',
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 14,
    width: '100%',
    maxWidth: 240,
  },
  orLine: { flex: 1, height: 1, backgroundColor: T.line },
  orText: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  codeWrap: {
    width: '100%',
    maxWidth: 240,
    position: 'relative',
    borderWidth: 1.5,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  codeInput: {
    width: '100%',
    textAlign: 'center',
    letterSpacing: 3,
    paddingVertical: 13,
    paddingHorizontal: 14,
    fontFamily: FONTS.monoBold,
    fontSize: 18,
    color: T.ink,
    backgroundColor: 'transparent',
  },
  codePlaceholderWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codePlaceholder: {
    fontFamily: FONTS.monoBold,
    fontSize: 18,
    letterSpacing: 3,
    color: T.mutedSoft,
  },
  codeHint: { fontFamily: FONTS.sans, fontSize: 10.5, color: T.mutedSoft, marginTop: 8 },
  // ── Leave-confirmation bottom sheet ──
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18,16,14,0.5)',
    zIndex: 60,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetExitIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  sheetSub: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 19 },
  sheetLeaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetLeaveText: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#fff' },
  sheetStayBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetStayText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
