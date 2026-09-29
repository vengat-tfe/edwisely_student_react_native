// Shared presentational pieces for the GoCode module (1:1 with the prototype).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';
import { PRODUCT_NAME } from '@core/config/brandStrings';

import { Icon } from './Icons';
import {
  diffMeta,
  FONTS,
  HERO_GRADIENT,
  inkOn,
  ST,
  T,
  TONE,
  TONE2,
  trackStatusMeta,
  type Tone,
} from './theme';
import type { TestResult } from './types';
import { stripEmoji } from './utils';

// ── card style helper ───────────────────────────────────────────────
export const cardStyle = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  padding: 14,
} as const;

// ── Chip / Diff ─────────────────────────────────────────────────────
export const Chip = ({
  children,
  color = T.muted,
  bg = 'transparent',
  mono,
  icon,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
  icon?: ReactNode;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    {icon}
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.monoBold : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

export const Diff = ({ d }: { d: string }): JSX.Element => {
  const m = diffMeta(d);
  return (
    <Chip bg={m.bg} color={m.fg} mono>
      {d}
    </Chip>
  );
};

/** Track status pill derived from progress: To do / In progress / Solved. */
export const StatusChip = ({ solved, total }: { solved: number; total: number }): JSX.Element => {
  const m = trackStatusMeta(solved, total);
  return (
    <Chip bg={m.bg} color={m.fg} mono>
      {m.label}
    </Chip>
  );
};

// ── Eyebrow / SecHead ───────────────────────────────────────────────
export const Eyebrow = ({
  children,
  color = T.muted,
  style,
}: {
  children: ReactNode;
  color?: string;
  style?: object;
}): JSX.Element => <Text style={[styles.eyebrow, { color }, style]}>{children}</Text>;

export const SecHead = ({
  label,
  eyebrow,
  cta,
}: {
  label: string;
  eyebrow?: string;
  cta?: ReactNode;
}): JSX.Element => (
  <View style={styles.secHead}>
    <View style={styles.secHeadLeft}>
      <Text style={styles.secHeadLabel}>{label}</Text>
      {eyebrow ? <Text style={styles.secHeadEyebrow}>· {eyebrow}</Text> : null}
    </View>
    {cta}
  </View>
);

// ── Bar / Ring ──────────────────────────────────────────────────────
export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
  style,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
  style?: object;
}): JSX.Element => (
  <View
    style={[{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }, style]}
  >
    <View
      style={{
        width: `${Math.min(100, Math.max(0, (value / max) * 100))}%`,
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
  track = T.surfaceAlt,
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
  const off = circ - (Math.min(100, value) / 100) * circ;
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
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

// ── Avatar ──────────────────────────────────────────────────────────
export const Avatar = ({
  initials,
  size = 34,
  color = TONE.solid,
}: {
  initials: string;
  size?: number;
  color?: string;
}): JSX.Element => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size,
      backgroundColor: color,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
      {initials}
    </Text>
  </View>
);

// ── HexIcon (clip-path hexagon badge) ───────────────────────────────
const hexPoints = (w: number, h: number): string =>
  [
    [0.25 * w, 0.04 * h],
    [0.75 * w, 0.04 * h],
    [1.0 * w, 0.5 * h],
    [0.75 * w, 0.96 * h],
    [0.25 * w, 0.96 * h],
    [0, 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

export const HexIcon = ({
  size = 46,
  from = TONE.solid,
  to = TONE.ink,
  children,
}: {
  size?: number;
  from?: string;
  to?: string;
  children?: ReactNode;
}): JSX.Element => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg style={StyleSheet.absoluteFill} width={size} height={size}>
      <Defs>
        <LinearGradient
          id={`hex-${from}-${to}`}
          x1="0"
          y1="0"
          x2={size}
          y2={size}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Polygon points={hexPoints(size, size)} fill={`url(#hex-${from}-${to})`} />
    </Svg>
    {children}
  </View>
);

// ── Primary button ──────────────────────────────────────────────────
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  tone = TONE,
  leftIcon,
  rightIcon,
  height = 44,
  fontSize = 14,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: Tone;
  leftIcon?: keyof typeof Icon;
  rightIcon?: keyof typeof Icon;
  height?: number;
  fontSize?: number;
  style?: object;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead = leftIcon ? Icon[leftIcon] : null;
  const Tail = rightIcon ? Icon[rightIcon] : null;
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        { backgroundColor: tone.solid, height, opacity: disabled || loading ? 0.5 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {Lead ? <Lead size={15} color={fg} /> : null}
          <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
          {Tail ? <Tail size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

export const OutlineButton = ({
  label,
  onPress,
  tone,
  leftIcon,
  rightIcon,
  height = 44,
  flex,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  leftIcon?: keyof typeof Icon;
  rightIcon?: keyof typeof Icon;
  height?: number;
  flex?: number;
}): JSX.Element => {
  const fg = tone ? tone.ink : T.ink;
  const Lead = leftIcon ? Icon[leftIcon] : null;
  const Tail = rightIcon ? Icon[rightIcon] : null;
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.outlineBtn,
        {
          height,
          flex,
          borderColor: tone ? tone.solid : T.line,
          backgroundColor: tone ? tone.soft : T.surface,
        },
      ]}
    >
      {Lead ? <Lead size={14} color={fg} /> : null}
      <Text style={[styles.outlineLabel, { color: fg }]}>{label}</Text>
      {Tail ? <Tail size={14} color={fg} /> : null}
    </Touchable>
  );
};

// ── AiPill / Stepper ────────────────────────────────────────────────
export const AiPill = ({ small }: { small?: boolean }): JSX.Element => (
  <View style={[styles.aiPill, { backgroundColor: TONE.soft }]}>
    <Icon.sparkles size={small ? 9 : 10} color={TONE.solid} />
    <Text style={[styles.aiPillText, { fontSize: small ? 9.5 : 10 }]}>AI</Text>
  </View>
);

export const Stepper = ({ step, total }: { step: number; total: number }): JSX.Element => (
  <View style={styles.stepperRow}>
    {Array.from({ length: total }).map((_, i) => {
      const on = i === step - 1;
      const done = i < step - 1;
      return (
        <View
          key={i}
          style={{
            height: 6,
            flex: on ? 1.6 : 1,
            borderRadius: 6,
            backgroundColor: done || on ? TONE.solid : T.line,
          }}
        />
      );
    })}
  </View>
);

// ── PageHeader (light) ──────────────────────────────────────────────
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
  topInset = 0,
  backDisabled = false,
}: {
  title: ReactNode;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  topInset?: number;
  // GC_018 — dim + block the back arrow when back navigation isn't available
  // (e.g. Run results while a run/submit is in flight), matching the Editor.
  backDisabled?: boolean;
}): JSX.Element => (
  <View style={[styles.pageHeader, { paddingTop: 14 + topInset }]}>
    {onBack ? (
      <Touchable
        accessibilityLabel="Back"
        disabled={backDisabled}
        onPress={onBack}
        style={[styles.backBtnLight, backDisabled ? { opacity: 0.4 } : null]}
      >
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
    ) : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      {typeof title === 'string' ? <Text style={styles.pageTitle}>{title}</Text> : title}
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

// ── GradientBg (measured pixels) ────────────────────────────────────
export const GradientBg = ({
  width,
  height,
  stops,
}: {
  width: number;
  height: number;
  stops: readonly string[];
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  const id = `gc-${stops.join('').replace(/[^a-z0-9]/gi, '')}`;
  const hex = (bx: number, by: number, w: number, h: number): string =>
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
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={width} y2={height} gradientUnits="userSpaceOnUse">
          {stops.map((c, i) => (
            <Stop key={i} offset={`${i / (stops.length - 1)}`} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill={`url(#${id})`} />
      <Polygon points={hex(width - 116, -38, 150, 150)} fill="rgba(255,255,255,0.09)" />
      <Polygon points={hex(-26, height - 60, 104, 104)} fill="rgba(255,255,255,0.07)" />
    </Svg>
  );
};

// ── HeroHeader (gradient hero with the GoCode brand row) ────────────
export const HeroHeader = ({
  eyebrow,
  title,
  titleAccent,
  sub,
  onBack,
  pills,
  topPad = 16,
  stops = HERO_GRADIENT,
}: {
  eyebrow?: string;
  title: string;
  titleAccent?: string;
  sub?: string;
  onBack?: () => void;
  pills?: { icon: keyof typeof Icon; label: string }[];
  topPad?: number;
  stops?: readonly string[];
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={[styles.hero, { paddingTop: topPad }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((q) => (q.w === width && q.h === height ? q : { w: width, h: height }));
      }}
    >
      <GradientBg width={size.w} height={size.h} stops={stops} />
      <View style={styles.heroBrandRow}>
        {onBack ? (
          <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtnDark}>
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
        ) : null}
        <View style={styles.heroBadge}>
          <Icon.code size={17} color="#fff" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.heroBrand}>GoCode</Text>
          <Text style={styles.heroBrandSub}>{PRODUCT_NAME} · Practice</Text>
        </View>
      </View>
      {eyebrow ? <Text style={styles.heroEyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.heroTitle}>
        {title}
        {titleAccent ? <Text style={styles.heroTitleAccent}>{titleAccent}</Text> : null}
      </Text>
      {sub ? <Text style={styles.heroSub}>{sub}</Text> : null}
      {pills && pills.length ? (
        <View style={styles.heroPills}>
          {pills.map((pl, i) => {
            const PI = Icon[pl.icon];
            return (
              <View key={i} style={styles.heroPill}>
                <PI size={13} color="#fff" />
                <Text style={styles.heroPillText}>{pl.label}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

// ── StatCard (home stats grid) ──────────────────────────────────────
export const StatCard = ({
  icon,
  value,
  label,
  color,
}: {
  icon: keyof typeof Icon;
  value: string;
  label: string;
  color: string;
}): JSX.Element => {
  const SI = Icon[icon];
  return (
    <View style={[cardStyle, styles.statCard]}>
      <SI size={14} color={color} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
};

// ── SearchBox ───────────────────────────────────────────────────────
export const SearchBox = ({
  value,
  onChange,
  placeholder,
  active,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  active?: boolean;
}): JSX.Element => (
  <View style={[styles.searchBox, { borderColor: active || value ? TONE.solid : T.line }]}>
    <Icon.search size={16} color={T.muted} />
    <TextInput
      value={value}
      onChangeText={(t) => onChange(stripEmoji(t))}
      placeholder={placeholder}
      placeholderTextColor={T.mutedSoft}
      style={styles.searchInput}
      // BUG_012 — force a SINGLE line so a long query scrolls horizontally inside the box
      // instead of wrapping onto a second line and spilling out over the search bar.
      multiline={false}
      numberOfLines={1}
      // ISS_019 — 20 chars truncated real searches (e.g. long problem/track titles on
      // Browse All Tracks). Filtering is client-side, so there's no backend reason to cap it low.
      maxLength={60}
    />
    {value ? (
      <Touchable accessibilityLabel="Clear" onPress={() => onChange('')}>
        <Icon.x size={15} color={T.mutedSoft} />
      </Touchable>
    ) : null}
  </View>
);

// ── Segmented control (tabs) ────────────────────────────────────────
export const Segmented = ({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}): JSX.Element => (
  <View style={styles.segmented}>
    {options.map((o) => {
      const on = o.id === value;
      return (
        <Touchable
          key={o.id}
          accessibilityLabel={o.label}
          onPress={() => onChange(o.id)}
          style={[styles.segItem, on ? styles.segItemOn : null]}
        >
          <Text
            style={{
              fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
              fontSize: 12,
              color: on ? T.ink : T.muted,
            }}
          >
            {o.label}
          </Text>
        </Touchable>
      );
    })}
  </View>
);

// ── FilterPill (scrollable pill row item) ───────────────────────────
export const FilterPill = ({
  label,
  on,
  onPress,
  leftCheck,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  leftCheck?: boolean;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[
      styles.filterPill,
      { borderColor: on ? TONE.solid : T.line, backgroundColor: on ? TONE.soft : T.surface },
    ]}
  >
    {leftCheck && on ? <Icon.check size={11} color={TONE.ink} /> : null}
    <Text
      style={{
        fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
        fontSize: 12.5,
        color: on ? TONE.ink : T.muted,
      }}
    >
      {label}
    </Text>
  </Touchable>
);

// ── TestCaseCard (Run + Submit) ─────────────────────────────────────
export const TestCaseCard = ({
  index,
  passed,
  rows,
  metrics,
}: {
  index: number;
  passed: boolean;
  rows?: { label: string; value: string; good?: boolean; bad?: boolean }[];
  metrics?: string;
}): JSX.Element => {
  const accent = passed ? ST.success : ST.danger;
  return (
    <View style={[cardStyle, { borderColor: `${accent}40` }]}>
      <View style={styles.tcHead}>
        <View style={[styles.tcBadge, { backgroundColor: accent }]}>
          {passed ? <Icon.check size={12} color="#fff" /> : <Icon.x size={11} color="#fff" />}
        </View>
        <Text style={styles.tcTitle}>Case {index}</Text>
        {metrics ? <Text style={styles.tcMetrics}>{metrics}</Text> : null}
        <Text style={[styles.tcVerdict, { color: accent }]}>{passed ? 'PASS' : 'FAIL'}</Text>
      </View>
      {rows?.map((r) => (
        <View key={r.label} style={{ marginTop: 6 }}>
          <Text style={styles.tcRowLabel}>{r.label}</Text>
          <Text
            style={[
              styles.tcRowValue,
              {
                color: r.good ? ST.success : r.bad ? ST.danger : T.ink,
                backgroundColor: r.good ? ST.successSoft : r.bad ? ST.dangerSoft : T.surfaceAlt,
              },
            ]}
          >
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
};

/** Compact metric line for a submit test_results[] row. */
export const submitMetric = (t: TestResult): string =>
  `${(t.time_taken ?? 0).toFixed(3)}s · ${Math.round((t.memory ?? 0) / 1)}KB`;

export { TONE2 };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  secHeadLeft: { flexDirection: 'row', alignItems: 'baseline', gap: 7, flex: 1, minWidth: 0 },
  secHeadLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secHeadEyebrow: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
  primaryBtn: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  outlineBtn: {
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
  },
  outlineLabel: { fontFamily: FONTS.sansSemibold, fontSize: 14 },
  aiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  aiPillText: { fontFamily: FONTS.monoBold, color: TONE.ink },
  stepperRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  pageHeader: {
    flexShrink: 0,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtnLight: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink, letterSpacing: -0.4 },
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 5 },
  hero: { paddingHorizontal: 18, paddingBottom: 20, overflow: 'hidden' },
  heroBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  backBtnDark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBrand: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff', letterSpacing: -0.3 },
  heroBrandSub: { fontFamily: FONTS.mono, fontSize: 9.5, color: 'rgba(255,255,255,0.72)' },
  heroEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 27,
    color: '#fff',
    lineHeight: 30,
    letterSpacing: -0.4,
    marginTop: 6,
  },
  heroTitleAccent: { fontFamily: FONTS.serifItalic, color: '#fff' },
  heroSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.88)', marginTop: 7, lineHeight: 18 },
  heroPills: { flexDirection: 'row', gap: 8, marginTop: 15, flexWrap: 'wrap' },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  heroPillText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: '#fff' },
  statCard: { flex: 1, padding: 12, borderRadius: 12, alignItems: 'flex-start' },
  statValue: { fontFamily: FONTS.monoBold, fontSize: 18, color: T.ink, marginTop: 5 },
  statLabel: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
    backgroundColor: T.surface,
    // BUG_012 — clip anything that would otherwise spill past the box (belt-and-braces with the
    // single-line input) so text can never render over the border.
    overflow: 'hidden',
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    paddingVertical: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    // BUG_012 — NO `lineHeight` and NO `height:'100%'` here. On iOS a `lineHeight` on a
    // single-line TextInput gives its text container a paragraph style that lets long text WRAP
    // onto a second line (overriding `multiline={false}`) and spill over the bar; the full-height
    // fill only existed to pair with it. Natural height + the row's `alignItems:'center'` keep it
    // vertically centred, and dropping the forced fill also avoids the descender clip #5 fixed.
  },
  segmented: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surfaceAlt,
    padding: 3,
    borderRadius: 10,
  },
  segItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 7,
  },
  segItemOn: { backgroundColor: T.surface },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  tcHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tcBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tcTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  tcMetrics: { marginLeft: 'auto', fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  tcVerdict: { fontSize: 11, fontFamily: FONTS.monoBold, marginLeft: 8 },
  tcRowLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tcRowValue: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 3,
  },
});
