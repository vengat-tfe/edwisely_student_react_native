// Shared presentational pieces for the Personality module (1:1 with the prototype).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, ST, T, type Tone } from './theme';
import type { BigFiveTrait, TraitKey } from './types';

/** Rounded card with a measured 135° gradient bg + the decorative rotated hexagon. */
export const GradientHero = ({
  from,
  to,
  radius = 16,
  padding = 20,
  children,
}: {
  from: string;
  to: string;
  radius?: number;
  padding?: number;
  children: ReactNode;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gid = `ph-${from.replace('#', '')}-${to.replace('#', '')}`;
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
    <View
      style={{ borderRadius: radius, overflow: 'hidden', padding }}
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
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gid})`} />
          <G rotation={12} origin={`${size.w - 104}, 40`}>
            <Polygon points={hex(size.w - 184, -40, 160, 160)} fill="rgba(255,255,255,0.1)" />
          </G>
        </Svg>
      ) : null}
      {children}
    </View>
  );
};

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

export const Avatar = ({
  initials,
  size = 34,
  color,
}: {
  initials: string;
  size?: number;
  color: string;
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
    <Text style={styles.secLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

export const TraitBar = ({
  trait,
  score,
  band,
  delta,
}: {
  trait: BigFiveTrait;
  score: number;
  band: string;
  /** PER-010 — change vs the previous semester (null/undefined when there's no prior report). */
  delta?: number | null;
}): JSX.Element => {
  const tone: Tone = trait.tone;
  return (
    <View>
      <View style={styles.traitTop}>
        <View style={[styles.traitKey, { backgroundColor: tone.soft }]}>
          <Text style={[styles.traitKeyText, { color: tone.ink }]}>{trait.key}</Text>
        </View>
        <Text style={styles.traitName}>{trait.name}</Text>
        <View style={[styles.bandPill, { backgroundColor: tone.soft }]}>
          <Text style={[styles.bandText, { color: tone.ink }]}>{band}</Text>
        </View>
        <Text style={styles.traitScore}>{score}</Text>
        {/* PER-010 — increase/decrease vs the previous semester, matching web. Only shown when a
            prior report exists and the value actually changed. */}
        {typeof delta === 'number' && delta !== 0 ? (
          <Text style={[styles.traitDelta, { color: delta > 0 ? ST.success : ST.danger }]}>
            {delta > 0 ? '▲' : '▼'}
            {Math.abs(delta)}
          </Text>
        ) : null}
      </View>
      <Bar value={score} color={tone.solid} height={7} />
    </View>
  );
};

// Radar (pentagon) chart of the five trait scores — O·C·E·A·N clockwise from the top: concentric
// grid pentagons + a filled score polygon in the archetype tone (0–100 → radius). The canvas is
// sized tight to the (top-heavy) pentagon so there's no dead space below. Each vertex has a REAL RN
// touch target (all five open a tooltip; SVG onPress was unreliable), and a full-cover backdrop
// closes the tooltip when you tap anywhere off it — popover-style.
const RADAR_KEYS: TraitKey[] = ['O', 'C', 'E', 'A', 'N'];
const HIT = 34; // px touch target around each vertex

export const TraitRadar = ({
  traits,
  tone,
  size = 224,
}: {
  /** Five traits in O·C·E·A·N order, each with a 0–100 score. */
  traits: { key: TraitKey; name: string; score: number }[];
  tone: Tone;
  size?: number;
}): JSX.Element => {
  const [sel, setSel] = useState<number | null>(null);
  const [tipW, setTipW] = useState(0);
  const cx = size / 2;
  const R = size * 0.33; // grid radius
  const outer = R + 15; // + label gap
  const pad = 8;
  // A vertex-up pentagon reaches `outer` above the centre but only ~0.809·outer below it, so size
  // the box to that (not a square) — kills the bottom gap.
  const height = Math.round(outer * (1 + Math.sin((54 * Math.PI) / 180)) + pad * 2);
  const cy = pad + outer;
  const ang = (i: number): number => ((-90 + i * 72) * Math.PI) / 180;
  const xy = (i: number, r: number): [number, number] => [
    cx + r * Math.cos(ang(i)),
    cy + r * Math.sin(ang(i)),
  ];
  const clamp = (v: number): number => Math.max(0, Math.min(100, v || 0));
  const ring = (r: number): string => RADAR_KEYS.map((_, i) => xy(i, r).join(',')).join(' ');
  const dots = traits.map((t, i) => xy(i, (clamp(t.score) / 100) * R));
  const data = dots.map(([x, y]) => `${x},${y}`).join(' ');
  const toggle = (i: number): void => {
    setTipW(0); // re-measure for the new label so it re-centres
    setSel((s) => (s === i ? null : i));
  };
  const selT = sel != null ? traits[sel] : null;
  const selP = sel != null ? dots[sel] : null;

  return (
    <View style={{ width: size, height }}>
      <Svg width={size} height={height}>
        {[0.25, 0.5, 0.75, 1].map((lvl) => (
          <Polygon
            key={lvl}
            points={ring(R * lvl)}
            fill="none"
            stroke={T.lineSoft}
            strokeWidth={1}
          />
        ))}
        {RADAR_KEYS.map((_, i) => {
          const [x, y] = xy(i, R);
          return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={T.lineSoft} strokeWidth={1} />;
        })}
        <Polygon points={data} fill={`${tone.solid}2E`} stroke={tone.solid} strokeWidth={2} />
        {dots.map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={sel === i ? 5 : 3} fill={tone.ink} />
        ))}
        {RADAR_KEYS.map((k, i) => {
          const [x, y] = xy(i, R + 15);
          return (
            <SvgText
              key={k}
              x={x}
              y={y + 4}
              fontSize={12}
              fontFamily={FONTS.monoBold}
              fill={T.muted}
              textAnchor="middle"
            >
              {k}
            </SvgText>
          );
        })}
      </Svg>

      {/* Backdrop: tapping anywhere off the dots/tooltip closes it. Sits above the chart but BELOW
          the dot targets (rendered next), so a dot tap still switches the tooltip. */}
      {sel != null ? (
        // Invisible backdrop — bare Pressable (no press feedback wanted); Touchable would need children.
        <Pressable
          accessibilityLabel="Close"
          onPress={() => setSel(null)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {/* Real RN touch targets over each vertex — all five reliably open the tooltip. */}
      {dots.map(([x, y], i) => (
        <Pressable
          key={i}
          accessibilityLabel={traits[i]?.name ?? 'trait'}
          onPress={() => toggle(i)}
          style={{
            position: 'absolute',
            left: x - HIT / 2,
            top: y - HIT / 2,
            width: HIT,
            height: HIT,
          }}
        />
      ))}

      {selT && selP ? (
        <View
          onLayout={(e) => setTipW(e.nativeEvent.layout.width)}
          style={[
            styles.radarTip,
            {
              left: Math.max(2, Math.min(size - tipW - 2, selP[0] - tipW / 2)),
              top: Math.max(2, selP[1] - 38),
              opacity: tipW ? 1 : 0, // hide the pre-measure frame so it doesn't jump
            },
          ]}
        >
          <Text style={styles.radarTipText}>
            {selT.name} · {selT.score}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  // Radar dot tooltip (trait name · value) — compact, hugs its text, black semi-transparent.
  radarTip: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.82)',
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  radarTipText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: '#fff' },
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
  pageTitle: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink, lineHeight: 26 },
  pageSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  secLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secEyebrow: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  traitTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  traitKey: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  traitKeyText: { fontFamily: FONTS.monoBold, fontSize: 12 },
  traitName: { flex: 1, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  bandPill: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999 },
  bandText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  traitScore: {
    fontFamily: FONTS.monoBold,
    fontSize: 13,
    color: T.ink,
    minWidth: 34,
    textAlign: 'right',
  },
  traitDelta: { fontFamily: FONTS.monoBold, fontSize: 11, minWidth: 30, textAlign: 'right' },
});
