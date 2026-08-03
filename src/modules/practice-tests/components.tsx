// Shared presentational pieces for the practice-tests module (1:1 with the
// Student_Mobile_Quizzes&tests prototype).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon, type IconProps } from './Icons';
import { FONTS, inkOn, T, TONE, type Tone } from './theme';

type IconCmp = (p: IconProps) => JSX.Element;

export const Chip = ({
  children,
  color = T.muted,
  bg = T.surfaceAlt,
  mono,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.mono : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View
      style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: height,
      }}
    />
  </View>
);

export const Ring = ({
  value,
  size = 46,
  stroke = 5,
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
  const circ = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, value));
  const off = circ - (pct / 100) * circ;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={stroke}
          />
          {/* At 0% the arc is a ZERO-LENGTH dash. Skipped entirely rather than drawn, because
              `strokeLinecap="round"` renders a zero-length dash as a stray round dot on Android
              while iOS draws nothing — so at 0% only the track shows, identically on both. */}
          {pct > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeDasharray={`${circ}`}
              strokeDashoffset={off}
              strokeLinecap="round"
            />
          ) : null}
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
}): JSX.Element => (
  <View style={styles.pageHeader}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
      <Icon.chevronLeft size={17} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        // Two lines: the column is narrow (back button + the right-hand CTA both eat into it), so
        // a one-liner clipped the subtitle mid-sentence on every phone width.
        <Text style={styles.pageSub} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secLabel} numberOfLines={1}>
      {label}
    </Text>
    {eyebrow ? (
      // Shrinks + ellipsizes so a long eyebrow (e.g. "CUMULATIVE ACCURACY") never runs past the
      // card's right edge — the label keeps its width, the eyebrow gives.
      <Text style={styles.secEyebrow} numberOfLines={1}>
        · {eyebrow.toUpperCase()}
      </Text>
    ) : null}
  </View>
);

/** Solid plum CTA matching the prototype `primaryBtn` (radius 9, weight 600). */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  tone = TONE,
  lead,
  trail,
  height = 48,
  fontSize = 15,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: Tone;
  lead?: IconCmp;
  trail?: IconCmp;
  height?: number;
  fontSize?: number;
  style?: object;
}): JSX.Element => {
  const Lead = lead;
  const Trail = trail;
  const fg = inkOn(tone.solid);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        { backgroundColor: tone.solid, height, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {Lead ? <Lead size={Math.round(fontSize + 1)} color={fg} /> : null}
      <Text style={[styles.primaryLabel, { fontSize, color: fg }]}>{label}</Text>
      {Trail ? <Trail size={Math.round(fontSize + 1)} color={fg} /> : null}
    </Touchable>
  );
};

/** Quiet bordered button (the prototype's Cancel / Done / End secondary style). */
export const GhostButton = ({
  label,
  onPress,
  color = T.ink,
  height = 46,
  fontSize = 14,
  style,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  height?: number;
  fontSize?: number;
  style?: object;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[styles.ghostBtn, { height }, style]}
  >
    <Text style={{ fontSize, fontFamily: FONTS.sansSemibold, color }}>{label}</Text>
  </Touchable>
);

/** The 3-up stat grid used by the confirm sheet and the results Overview/Time tabs. */
export const StatCells = ({
  cells,
  vSize = 18,
}: {
  cells: { v: string; l: string }[];
  vSize?: number;
}): JSX.Element => (
  <View style={styles.statRow}>
    {cells.map((s, i) => (
      <View key={i} style={styles.statCell}>
        <Text style={[styles.statValue, { fontSize: vSize }]} numberOfLines={1}>
          {s.v}
        </Text>
        <Text style={styles.statLabel}>{s.l.toUpperCase()}</Text>
      </View>
    ))}
  </View>
);

/** Search input with the prototype's leading icon + clear button. */
export const SearchBox = ({
  value,
  onChange,
  placeholder,
  tone = TONE,
  large,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  tone?: Tone;
  large?: boolean;
}): JSX.Element => (
  <View style={styles.searchWrap}>
    <Icon.search
      size={15}
      color={T.mutedSoft}
      style={{ position: 'absolute', left: large ? 13 : 12, zIndex: 1 }}
    />
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={T.mutedSoft}
      autoCapitalize="none"
      autoCorrect={false}
      style={[
        styles.searchInput,
        {
          height: large ? 42 : 40,
          fontSize: large ? 14 : 13.5,
          paddingHorizontal: large ? 38 : 34,
          borderColor: value ? tone.solid : T.line,
        },
      ]}
    />
    {value ? (
      <Touchable
        accessibilityLabel="Clear search"
        onPress={() => onChange('')}
        onPressIn={() => onChange('')}
        style={[styles.searchClear, { right: large ? 9 : 8 }]}
      >
        <Icon.x size={large ? 13 : 12} color={T.muted} />
      </Touchable>
    ) : null}
  </View>
);

/** Mount animation matching the prototype's `l1-rise` (sheets) / `pop` (modals). */
const Rise = ({ children, pop }: { children: ReactNode; pop?: boolean }): JSX.Element => {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: pop ? 180 : 220, useNativeDriver: true }).start();
  }, [anim, pop]);
  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [
          { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [pop ? 8 : 6, 0] }) },
          ...(pop
            ? [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.99, 1] }) }]
            : []),
        ],
      }}
    >
      {children}
    </Animated.View>
  );
};

/** Bottom-sheet shell — absolute-fill overlay (NOT a native Modal, per the app rule):
 *  dim backdrop, rounded rising panel with the grab handle. */
export const SheetOverlay = ({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.sheetBackdropWrap}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetBackdrop}>
        <View />
      </Touchable>
      <Rise>
        <View style={[styles.sheetPanel, { paddingBottom: 18 + insets.bottom }]}>
          <View style={styles.sheetHandle} />
          {children}
        </View>
      </Rise>
    </View>
  );
};

/** Centered confirm card — absolute-fill overlay with the prototype `pop` animation. */
export const CenterModal = ({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}): JSX.Element => (
  <View style={styles.modalBackdropWrap}>
    <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetBackdrop}>
      <View />
    </Touchable>
    <Rise pop>
      <View style={styles.modalCard}>{children}</View>
    </Rise>
  </View>
);

/** Measured 135° gradient panel with the prototype's rotated hex decoration. */
export const GradientPanel = ({
  tone,
  decorSize = 150,
  style,
  children,
}: {
  tone: Tone;
  decorSize?: number;
  style?: object;
  children: ReactNode;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gid = `ptgrad-${tone.solid.replace('#', '')}`;
  const s = decorSize;
  const hexPts = `${0.25 * s},${0.04 * s} ${0.75 * s},${0.04 * s} ${s},${0.5 * s} ${0.75 * s},${0.96 * s} ${0.25 * s},${0.96 * s} 0,${0.5 * s}`;
  // prototype: top −40/right −24 at 150 · top −50/right −30 at 180, rotated 12°.
  const decorX = size.w - s + (s === 150 ? 24 : 30);
  const decorY = s === 150 ? -40 : -50;
  return (
    <View
      style={[styles.gradientPanel, { backgroundColor: tone.solid }, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {size.w > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={tone.solid} />
              <Stop offset="1" stopColor={tone.ink} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gid})`} />
          <G transform={`translate(${decorX}, ${decorY}) rotate(12, ${s / 2}, ${s / 2})`}>
            <Polygon points={hexPts} fill="rgba(255,255,255,0.1)" />
          </G>
        </Svg>
      ) : null}
      {children}
    </View>
  );
};

// ── skeletons ────────────────────────────────────────────────────────────────

/** One placeholder quiz card mirroring QuizCard's layout (chip row, title, foot row). */
const SkelQuizCard = (): JSX.Element => (
  <View style={styles.skelCard}>
    <View style={styles.skelRowBetween}>
      <Skeleton width={92} height={20} radius={6} color={T.surfaceAlt} />
      <Skeleton width={74} height={20} radius={999} color={T.surfaceAlt} />
    </View>
    <Skeleton width="72%" height={16} radius={5} color={T.surfaceAlt} />
    <Skeleton width="38%" height={11} radius={4} color={T.surfaceAlt} />
    <View style={styles.skelRowBetween}>
      <Skeleton width={48} height={48} radius={24} color={T.surfaceAlt} />
      <Skeleton width={110} height={34} radius={9} color={T.surfaceAlt} />
    </View>
  </View>
);

/** Just the quiz-card shimmers — used on pull-to-refresh so the real filters strip
 *  stays put and only the data area shimmers. */
export const QuizListSkeleton = (): JSX.Element => (
  <View style={styles.skelList}>
    {Array.from({ length: 4 }).map((_, i) => (
      <SkelQuizCard key={i} />
    ))}
  </View>
);

/** Screen-shaped first-paint skeleton for the hub (filters strip + cards). Used only for
 *  the initial load, when there's no data yet to render the real filters from. */
export const HomeSkeleton = (): JSX.Element => (
  <View>
    <View style={styles.skelFilters}>
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {[76, 88, 88].map((w, i) => (
          <Skeleton key={i} width={w} height={30} radius={999} color={T.surfaceAlt} />
        ))}
      </View>
      <Skeleton width="100%" height={40} radius={11} color={T.surfaceAlt} />
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {[64, 120, 104].map((w, i) => (
          <Skeleton key={i} width={w} height={30} radius={999} color={T.surfaceAlt} />
        ))}
      </View>
    </View>
    <QuizListSkeleton />
  </View>
);

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  chip: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999 },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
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
  pageTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    letterSpacing: -0.4,
    lineHeight: 25,
    color: T.ink,
  },
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  secHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    marginTop: 2,
    marginBottom: 10,
  },
  secLabel: {
    fontSize: 14,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    letterSpacing: -0.1,
    flexShrink: 0,
  },
  secEyebrow: {
    fontSize: 10.5,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    letterSpacing: 0.4,
    flexShrink: 1,
    minWidth: 0,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, color: '#FFFFFF' },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  statRow: { flexDirection: 'row', gap: 9 },
  statCell: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statValue: { fontFamily: FONTS.monoExtraBold, color: T.ink },
  statLabel: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 2,
  },
  searchWrap: { justifyContent: 'center' },
  searchInput: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 11,
    fontFamily: FONTS.sans,
    color: T.ink,
    backgroundColor: T.bg,
    paddingVertical: 0,
  },
  searchClear: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdropWrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 95,
    backgroundColor: 'rgba(18,16,14,0.45)',
    justifyContent: 'flex-end',
  },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject },
  sheetPanel: {
    width: '100%',
    backgroundColor: T.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 14,
  },
  modalBackdropWrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 120,
    backgroundColor: 'rgba(18,16,14,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
    backgroundColor: T.surface,
    borderRadius: 18,
    padding: 20,
  },
  gradientPanel: { position: 'relative', overflow: 'hidden' },
  skelFilters: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    paddingTop: 11,
    paddingBottom: 10,
    paddingHorizontal: 16,
    gap: 9,
  },
  skelList: { paddingHorizontal: 16, paddingTop: 14, gap: 11 },
  skelCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 15,
    paddingVertical: 14,
    paddingHorizontal: 15,
    gap: 9,
  },
  skelRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
