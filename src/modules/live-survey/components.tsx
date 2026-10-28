// Shared bits for the Live Survey flow — the serif PageHeader, the phase
// background gradient, the progress Bar, chips, the primary button, the two
// looping "live" animations (blink dot + pulse ring), and the class-results
// renderer. All values 1:1 with the prototype's inline styles.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useState } from 'react';

import { Touchable } from '@core/components';
import { RichText } from '@modules/live-interactive-teaching';

import { hasAnswer, needsRichRender } from './answers';
import { Icon } from './Icons';
import { SV_EMOJI, SV_LIKERT } from './scales';
import type { SurveyAnswer, SurveyQuestion, SurveyTally, SurveyWord } from './types';
import { FONTS, ORANGE, ST, T, TEAL, type Tone, inkOn } from './theme';

/**
 * How tall a picture inside a question or an option is allowed to get.
 *
 * A portrait screenshot pasted into a question renders at the full column width, which on a phone
 * is taller than the screen — the options end up below the fold and the question looks empty. The
 * picture is scaled down to this instead; tapping it still opens the full-size viewer. Matches the
 * cap the faculty app uses, so both sides show a question at the same size.
 */
export const IMAGE_MAX_HEIGHT = 180;

// ── PageHeader (serif title + optional right-hand action, e.g. the "Anonymous" chip) ──
export function PageHeader({
  title,
  subtitle,
  onBack,
  action,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  action?: ReactNode;
  /** safe-area top inset — the header pads below it (added to the base 14px). */
  topInset?: number;
}): JSX.Element {
  return (
    <View style={[styles.header, { paddingTop: 14 + topInset }]}>
      <Touchable onPress={onBack} style={styles.backBtn} accessibilityLabel="Back">
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
      <View style={styles.headerText}>
        <Text style={styles.hTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.hSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.headerAction}>{action}</View> : null}
    </View>
  );
}

// ── Phase background: a vertical gradient from `from` (top) fading to T.bg by
// `stopAt` (0..1), then solid bg. RN has no CSS gradient → painted with svg. ──
export function PhaseGradient({ from, stopAt }: { from: string; stopAt: number }): JSX.Element {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gid = `pg-${from.replace('#', '')}-${Math.round(stopAt * 100)}`;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 && box.h > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2={box.h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={from} />
              <Stop offset={String(stopAt)} stopColor={T.bg} />
              <Stop offset="1" stopColor={T.bg} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
    </View>
  );
}

// ── Rounded gradient medallion (prototype `linear-gradient(135deg, from, to)`),
// centred children on top. Used for the lobby / code / transition badges. ──
export function GradientBadge({
  size,
  radius,
  from,
  to,
  children,
  style,
}: {
  size: number;
  radius: number;
  from: string;
  to: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element {
  const gid = `gb-${from.replace('#', '')}-${to.replace('#', '')}-${size}`;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={size}
          height={size}
          rx={radius}
          ry={radius}
          fill={`url(#${gid})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

// ── Progress / result bar (outer track + filled inner, radius = height) ──
export function Bar({
  value,
  color,
  track,
  height = 9,
}: {
  value: number;
  color: string;
  track: string;
  height?: number;
}): JSX.Element {
  return (
    <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
      <View
        style={{
          width: `${Math.min(100, value)}%`,
          height: '100%',
          backgroundColor: color,
          borderRadius: height,
        }}
      />
    </View>
  );
}

// ── Pill chip (icon + label), used on the lobby ──
export function Chip({
  icon,
  label,
  color,
  bg,
}: {
  icon: ReactNode;
  label: string;
  color: string;
  bg: string;
}): JSX.Element {
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {icon}
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

// ── Primary (filled) button — matches the prototype's primaryBtn() ──
export function PrimaryButton({
  label,
  onPress,
  tone,
  disabled,
  height = 46,
  fontSize = 14.5,
  trailingArrow,
  style,
}: {
  label: string;
  onPress: () => void;
  tone: Tone;
  disabled?: boolean;
  height?: number;
  fontSize?: number;
  trailingArrow?: boolean;
  style?: StyleProp<ViewStyle>;
}): JSX.Element {
  const ink = inkOn(tone.solid);
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={[
        styles.primaryBtn,
        { height, backgroundColor: tone.solid, opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      <Text style={[styles.primaryBtnText, { color: ink, fontSize }]}>{label}</Text>
      {trailingArrow ? <Icon.arrowRight size={15} color={ink} /> : null}
    </Touchable>
  );
}

// ── Blinking dot/element (prototype `sv-blink` 1.4s, opacity 1 → 0.3 → 1) ──
export function Blink({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element {
  const op = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(op, { toValue: 0.3, duration: 700, useNativeDriver: true }),
        Animated.timing(op, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [op]);
  return <Animated.View style={[style, { opacity: op }]}>{children}</Animated.View>;
}

// ── Expanding pulse ring (prototype `l1-pulse` 1.8s: scale 1 → 2.3, opacity 0.45 → 0) ──
export function PulseRing({ color, size }: { color: string; size: number }): JSX.Element {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 1800, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  const scale = v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 2.3, 2.3] });
  const opacity = v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.45, 0, 0] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ scale }],
      }}
    />
  );
}

// ── Class-results renderer (per question kind), 1:1 with the prototype's SurveyResult.
// `tally` is everyone else's answers; this student's own answer (`mine`) is added
// back here, exactly as the prototype adds its +1. ──
export function SurveyResult({
  q,
  mine,
  tone,
  tally,
  onImagePress,
}: {
  q: SurveyQuestion;
  mine: SurveyAnswer;
  tone: Tone;
  tally: SurveyTally;
  /** Tap an option's picture to open it full-screen. Omitted, pictures stay inert, which is
   *  what the live runner wants while a question is still open. */
  onImagePress?: (uri: string) => void;
}): JSX.Element | null {
  const dist = tally.dist;
  // Distinct respondents (not answer rows), so a multi-select doesn't inflate the base.
  const total = Math.max(1, tally.respondents + (hasAnswer(mine) ? 1 : 0));
  // `noUncheckedIndexedAccess` is on — array reads are `number | undefined`; `at`
  // treats a missing bucket as 0.
  const at = (arr: number[], i: number): number => arr[i] ?? 0;

  const row = (
    label: string,
    count: number,
    hot: boolean,
    key: string | number,
    /** the option's authored body — rendered rich (code / LaTeX / table / image) when it is */
    html?: string,
  ): JSX.Element => {
    const pct = Math.round((count / total) * 100);
    return (
      <View key={key} style={styles.resRow}>
        <View style={styles.resRowTop}>
          <View style={styles.resLabelWrap}>
            {html && needsRichRender(html) ? (
              <View style={styles.resLabelRich}>
                <RichText
                  value={html}
                  fontSize={12.5}
                  onImagePress={onImagePress}
                  maxImageHeight={IMAGE_MAX_HEIGHT}
                />
              </View>
            ) : (
              <Text style={[styles.resLabel, hot ? styles.resLabelHot : null]}>{label}</Text>
            )}
            {hot ? (
              <Text style={[styles.youTag, { color: tone.ink, backgroundColor: tone.soft }]}>
                YOU
              </Text>
            ) : null}
          </View>
          <Text style={styles.resPct}>{pct}%</Text>
        </View>
        <Bar value={pct} color={hot ? tone.solid : `${tone.solid}66`} track={T.surfaceAlt} />
      </View>
    );
  };

  if (q.kind === 'mcq-single' || q.kind === 'mcq-multi') {
    return (
      <View>
        {q.options.map((o, i) => {
          const sel = Array.isArray(mine) ? mine.includes(i) : mine === i;
          return row(o.label, at(dist, i) + (sel ? 1 : 0), sel, o.id, o.html);
        })}
      </View>
    );
  }

  if (q.kind === 'yes-no') {
    return (
      <View>
        {['Yes', 'No'].map((o, i) => row(o, at(dist, i) + (mine === i ? 1 : 0), mine === i, i))}
      </View>
    );
  }

  if (q.kind === 'likert-5') {
    return (
      <View>
        {SV_LIKERT.map((o, i) => row(o, at(dist, i) + (mine === i ? 1 : 0), mine === i, i))}
      </View>
    );
  }

  if (q.kind === 'rating-5') {
    const d = [0, 1, 2, 3, 4].map((i) => at(dist, i) + (mine === i + 1 ? 1 : 0));
    const sum = d.reduce((a, b) => a + b, 0) || 1;
    const avg = (d.reduce((a, b, i) => a + b * (i + 1), 0) / sum).toFixed(1);
    return (
      <View>
        <View style={styles.avgRow}>
          <Text style={styles.avgNum}>{avg}</Text>
          <Text style={styles.avgMeta}>avg · {total} responses</Text>
        </View>
        {[5, 4, 3, 2, 1].map((n) => row('★'.repeat(n), at(d, n - 1), mine === n, n))}
      </View>
    );
  }

  if (q.kind === 'emoji') {
    return (
      <View style={styles.emojiResRow}>
        {SV_EMOJI.map((em, i) => {
          const c = at(dist, i) + (mine === i ? 1 : 0);
          const pct = Math.round((c / total) * 100);
          const on = mine === i;
          return (
            <View key={i} style={styles.emojiResCell}>
              <Text style={[styles.emojiResGlyph, on ? null : styles.emojiDim]}>{em.e}</Text>
              <Text
                style={[
                  styles.emojiResPct,
                  { color: on ? tone.ink : T.muted, fontFamily: FONTS.monoBold },
                ]}
              >
                {pct}%
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'nps') {
    const d = Array.from({ length: 11 }, (_, i) => at(dist, i) + (mine === i ? 1 : 0));
    const sum = d.reduce((a, b) => a + b, 0) || 1;
    const det = d.slice(0, 7).reduce((a, b) => a + b, 0);
    const pas = at(d, 7) + at(d, 8);
    const pro = at(d, 9) + at(d, 10);
    const score = Math.round((pro / sum - det / sum) * 100);
    return (
      <View>
        <View style={styles.avgRow}>
          <Text style={styles.avgNum}>{score}</Text>
          <Text style={styles.avgMeta}>NPS · {sum} responses</Text>
        </View>
        <View style={styles.npsSegBar}>
          <View style={{ width: `${(det / sum) * 100}%`, backgroundColor: ST.danger }} />
          <View style={{ width: `${(pas / sum) * 100}%`, backgroundColor: ST.warning }} />
          <View style={{ width: `${(pro / sum) * 100}%`, backgroundColor: ST.success }} />
        </View>
        <View style={styles.npsLegend}>
          <Text style={styles.npsLegendText}>Detractors {Math.round((det / sum) * 100)}%</Text>
          <Text style={styles.npsLegendText}>Passives {Math.round((pas / sum) * 100)}%</Text>
          <Text style={styles.npsLegendText}>Promoters {Math.round((pro / sum) * 100)}%</Text>
        </View>
      </View>
    );
  }

  if (q.kind === 'word-cloud') {
    const words: SurveyWord[] = tally.words.map((w) => ({ ...w }));
    if (typeof mine === 'string' && mine.trim()) {
      const ex = words.find((w) => w.t.toLowerCase() === mine.trim().toLowerCase());
      // Merging into an existing word counted it but never flagged it as this student's,
      // so the moment somebody else said the same word — the normal case in a cloud —
      // their own answer lost every trace of being theirs.
      if (ex) {
        ex.n += 1;
        ex.you = true;
      } else words.push({ t: mine.trim(), n: 1, you: true });
    }
    const max = Math.max(...words.map((w) => w.n), 1);
    return (
      <View style={styles.wordCloud}>
        {words.map((w, i) => (
          <Text
            key={`${w.t}-${i}`}
            style={{
              fontFamily: FONTS.serif,
              fontSize: 15 + (w.n / max) * 24,
              lineHeight: Math.round((15 + (w.n / max) * 24) * 1.1),
              color: w.you ? tone.solid : i % 2 ? TEAL.ink : ORANGE.ink,
              // Colour alone is not a marker in a cloud that is already multicoloured —
              // the underline is what actually says "this one is yours".
              ...(w.you ? { textDecorationLine: 'underline' as const } : null),
            }}
          >
            {w.t}
          </Text>
        ))}
      </View>
    );
  }

  if (q.kind === 'short-text') {
    const items = [
      ...(typeof mine === 'string' && mine.trim() ? [{ t: mine, you: true }] : []),
      ...tally.samples.map((t) => ({ t, you: false })),
    ];
    return (
      <View style={styles.textList}>
        {items.map((r, i) => (
          <View
            key={i}
            style={[
              styles.textItem,
              {
                backgroundColor: r.you ? tone.soft : T.surfaceAlt,
                borderColor: r.you ? `${tone.solid}33` : T.lineSoft,
              },
            ]}
          >
            <Text style={styles.textItemText}>
              {r.t}
              {r.you ? <Text style={[styles.textItemYou, { color: tone.ink }]}> · you</Text> : null}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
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
    backgroundColor: T.bg,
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
    lineHeight: 26,
    color: T.ink,
  },
  hSub: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  headerAction: { flexShrink: 0 },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  chipText: { fontFamily: FONTS.monoMedium, fontSize: 11.5 },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 16,
  },
  primaryBtnText: { fontFamily: FONTS.sansSemibold },

  // Results
  resRow: { marginBottom: 9 },
  resRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  resLabelWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // A rich option label (code / table / LaTeX) needs a real width to lay out in the row.
  resLabelRich: { flex: 1, minWidth: 0 },
  resLabel: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.ink },
  resLabelHot: { fontFamily: FONTS.sansBold },
  youTag: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  resPct: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.mutedSoft },

  avgRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 11 },
  avgNum: { fontFamily: FONTS.monoBold, fontSize: 26, color: T.ink },
  avgMeta: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted },

  emojiResRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  emojiResCell: { flex: 1, alignItems: 'center' },
  emojiResGlyph: { fontSize: 30, lineHeight: 36 },
  emojiDim: { opacity: 0.55 },
  emojiResPct: { fontSize: 12, marginTop: 3 },

  npsSegBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 8,
  },
  npsLegend: { flexDirection: 'row', justifyContent: 'space-between' },
  npsLegendText: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted },

  wordCloud: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },

  textList: { gap: 8 },
  textItem: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 13 },
  textItemText: { fontFamily: FONTS.sans, fontSize: 13, color: T.ink, lineHeight: 19 },
  textItemYou: { fontFamily: FONTS.monoBold, fontSize: 9 },
});
