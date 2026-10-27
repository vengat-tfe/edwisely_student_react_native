// Shared building blocks for the result screens — 1:1 with the prototype's ring,
// stat cards, bar rows, tabs, integrity panel and expandable review list.
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Touchable } from '@core/components';

import { cardStyle } from '../components';
import { isRichContent, RichText } from '../RichContent';
import { Icon } from '../Icons';
import type { Difficulty, Proctor } from '../types';
import { FONTS, ORANGE, ST, T, type Tone } from '../theme';
import { fmtMMSS, fmtT, fmtTheta } from './compute';

// Plain-text preview for the collapsed review row (1-line title). The question body is HTML,
// so without stripping, the row shows literal `<pre style=…>` markup. Drop tags, decode the
// few entities that matter, and collapse whitespace so the title reads as clean text.
export const plainPreview = (s: string): string =>
  (s ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// ── inline **bold** / `code` renderer ──
const tokenize = (s: string): { t: 'b' | 'c' | 'p'; s: string }[] => {
  const out: { t: 'b' | 'c' | 'p'; s: string }[] = [];
  const re = /\*\*(.+?)\*\*|`(.+?)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: 'p', s: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: 'b', s: m[1] });
    else out.push({ t: 'c', s: m[2] ?? '' });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ t: 'p', s: s.slice(last) });
  return out;
};
export const MdText = ({
  value,
  style,
}: {
  value: string;
  style?: StyleProp<TextStyle>;
}): JSX.Element => (
  <Text style={style}>
    {tokenize(value).map((tk, i) =>
      tk.t === 'b' ? (
        <Text key={i} style={{ fontFamily: FONTS.sansBold }}>
          {tk.s}
        </Text>
      ) : tk.t === 'c' ? (
        <Text
          key={i}
          style={{ fontFamily: FONTS.mono, backgroundColor: T.surfaceAlt, color: ORANGE.ink }}
        >
          {tk.s}
        </Text>
      ) : (
        tk.s
      ),
    )}
  </Text>
);

export const Ring = ({
  pct,
  size,
  stroke,
  color,
  track,
  inner,
}: {
  pct: number;
  size: number;
  stroke: number;
  color: string;
  track: string;
  inner?: string;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (pct / 100) * c;
  const ctr = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={ctr} cy={ctr} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <Circle
          cx={ctr}
          cy={ctr}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text
          style={{
            fontFamily: FONTS.monoBold,
            fontSize: Math.round(size * 0.24),
            color: inner ?? color,
          }}
        >
          {pct}%
        </Text>
      </View>
    </View>
  );
};

export const StatCard = ({
  v,
  l,
  c,
  style,
}: {
  v: string | number;
  l: string;
  c?: string;
  /** Width/layout override (e.g. a 2-column grid needs a ~48% flex-basis). */
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <View style={[styles.stat, style]}>
    {/* One line, no ellipsis — a wider value (e.g. "−1.50") shrinks slightly to fit rather than
        wrapping to a second line or truncating with "…". */}
    <Text
      style={[styles.statV, c ? { color: c } : null]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
    >
      {v}
    </Text>
    <Text style={styles.statL}>{l}</Text>
  </View>
);

export const BarRow = ({
  label,
  sub,
  pct,
  color,
}: {
  label: string;
  sub?: string;
  pct: number;
  color: string;
}): JSX.Element => (
  <View style={{ marginBottom: 11 }}>
    <View style={styles.barTop}>
      <Text style={styles.barLabel} numberOfLines={1}>
        {label}
      </Text>
      {sub ? <Text style={styles.barSub}>{sub}</Text> : null}
      <Text style={[styles.barPct, { color }]}>{pct}%</Text>
    </View>
    <View style={styles.barwrap}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
    </View>
  </View>
);

export const Callout = ({
  children,
  bg,
  border,
  icon,
}: {
  children: ReactNode;
  bg: string;
  border: string;
  icon: ReactNode;
}): JSX.Element => (
  <View style={[styles.callout, { backgroundColor: bg, borderColor: border }]}>
    {icon}
    <Text style={styles.calloutText}>{children}</Text>
  </View>
);

export const SecLabel = ({ label, title }: { label: string; title: string }): JSX.Element => (
  <>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.secL}>{title}</Text>
  </>
);

export const ResultTabs = ({
  tabs,
  tab,
  setTab,
  tone,
}: {
  tabs: [string, string][];
  tab: string;
  setTab: (k: string) => void;
  tone: Tone;
}): JSX.Element => (
  <View style={styles.tabsWrap}>
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabsRow}
    >
      {tabs.map(([k, l]) => {
        const on = tab === k;
        return (
          <Touchable
            key={k}
            accessibilityLabel={l}
            onPress={() => setTab(k)}
            style={[
              styles.tabBtn,
              on ? { backgroundColor: tone.solid, borderColor: 'transparent' } : null,
            ]}
          >
            <Text style={[styles.tabText, { color: on ? '#fff' : T.muted }]}>{l}</Text>
          </Touchable>
        );
      })}
    </ScrollView>
  </View>
);

export const ResultHeader = ({
  title,
  sub,
  rightTop,
  rightBottom,
  onBack,
  insetsTop,
}: {
  title: string;
  sub: string;
  rightTop: string;
  rightBottom: string;
  onBack: () => void;
  insetsTop: number;
}): JSX.Element => (
  <View style={[styles.head, { paddingTop: insetsTop + 12 }]}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.headBack}>
      <Icon.chevronLeft size={16} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.headTitle}>{title}</Text>
      <Text style={styles.headSub} numberOfLines={1}>
        {sub}
      </Text>
    </View>
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={styles.headScore}>{rightTop}</Text>
      <Text style={styles.headScoreSub}>{rightBottom}</Text>
    </View>
  </View>
);

// ── Integrity tab (shared — added to Adaptive too, per the brief) ──
export const IntegrityTab = ({ proctor }: { proctor: Proctor }): JSX.Element => {
  const color = proctor.flagged ? ST.danger : proctor.warnings > 0 ? ST.warning : ST.success;
  const bg = proctor.flagged
    ? ST.dangerSoft
    : proctor.warnings > 0
      ? ST.warningSoft
      : ST.successSoft;
  const title = proctor.flagged
    ? 'Flagged for malpractice review'
    : proctor.warnings > 0
      ? `${proctor.warnings} warning${proctor.warnings === 1 ? '' : 's'} logged`
      : 'No integrity issues detected';
  const desc = proctor.flagged
    ? 'A reviewer will confirm your score against the event log.'
    : 'Tab switches, focus loss and connection drops are monitored during the test.';
  return (
    <>
      <View style={cardStyle}>
        <SecLabel label="proctoring outcome" title="Integrity status" />
        <View style={styles.intRow}>
          <View style={[styles.intIcon, { backgroundColor: bg }]}>
            <Icon.shield size={22} color={color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.intTitle, { color }]}>{title}</Text>
            <Text style={styles.intDesc}>{desc}</Text>
          </View>
        </View>
      </View>
      <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
        <View style={styles.logHead}>
          <Icon.shield size={15} color={T.muted} />
          <Text style={styles.logTitle}>Proctoring log</Text>
          <Text style={styles.logCount}>
            {proctor.events.length} event{proctor.events.length === 1 ? '' : 's'}
          </Text>
        </View>
        {proctor.events.length === 0 ? (
          <Text style={[styles.cleanText, { paddingHorizontal: 14, paddingVertical: 13 }]}>
            No proctoring events were recorded — a clean attempt.
          </Text>
        ) : (
          proctor.events.map((e, i) => (
            <View key={i} style={styles.logRow}>
              <View
                style={[
                  styles.logDot,
                  { backgroundColor: e.sev === 'warn' ? ST.warning : T.mutedSoft },
                ]}
              />
              {/* `detail` is the server's extra_details: WHICH detection/reason this row was.
                  ~23 device detections share the "Security warning" text and all five
                  auto-submit paths share "Auto-submitted", so without it a row says nothing.
                  `×N` appears when the backend COLLAPSES repeats into one row, and `when` is
                  then the LAST sighting — with firstWhen on the second line it reads as the
                  span the condition held, which is what a persistent detection actually means.
                  All three are absent on an uncollapsed/older response ⇒ renders as before.
                  2 lines so a longer detection name isn't clipped. */}
              <Text style={styles.logMsg} numberOfLines={2}>
                {e.detail ? `${e.txt} · ${e.detail}` : e.txt}
                {(e.count ?? 1) > 1 ? ` ×${e.count}` : ''}
              </Text>
              {e.when ? (
                <Text style={styles.logAt} numberOfLines={2}>
                  {(e.count ?? 1) > 1 && e.firstWhen ? `${e.firstWhen}\n→ ${e.when}` : e.when}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>
    </>
  );
};

// ── Review tab (shared by both) ──
export interface ReviewItem {
  q: string;
  options: string[];
  answer: number;
  topic: string;
  bloom?: string;
  sol: string;
  picked: number | null;
  time: number;
  /** Actual mark awarded (correct → +ve, wrong → −ve/0). Null → no per-question mark to show. */
  marksScored?: number | null;
  diff?: Difficulty;
  // Adaptive-path extras (present only for the adaptive review):
  aimedAt?: number; // theta the test aimed at for this question
  timeSec?: number; // your time (s) — shown against the class average
  classSec?: number; // class-average time (s) for this difficulty
  // Optional image URLs (adaptive review sends question_img / option_img / solution_image).
  qImg?: string;
  optionImgs?: (string | undefined)[]; // parallel to `options`
  solImg?: string;
}
const diffBg = (d: Difficulty): string =>
  d === 'Hard' ? ST.dangerSoft : d === 'Easy' ? ST.successSoft : ST.warningSoft;
const diffFg = (d: Difficulty): string =>
  d === 'Hard' ? ST.danger : d === 'Easy' ? ST.success : '#8A5A08';
// Time vs class average: slower (>1.25×) → warning ↑, faster (<0.75×) → tone ↓.
const vsArrow = (t: number, c: number): string => (t > c * 1.25 ? ' ↑' : t < c * 0.75 ? ' ↓' : '');
const vsColor = (t: number, c: number, tone: Tone): string =>
  t > c * 1.25 ? ST.warning : t < c * 0.75 ? tone.solid : T.mutedSoft;
// Awarded-mark label: trim trailing zeros (1 → "1", 0.5 → "0.5", −0.5 → "−0.5"). The caller adds
// the "+" for a correct answer; a wrong answer's value already carries its own sign.
const fmtMark = (n: number): string => String(+n.toFixed(2));

export const ReviewTab = ({
  items,
  tone,
  intro,
}: {
  items: ReviewItem[];
  tone: Tone;
  intro?: string;
}): JSX.Element => {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ gap: 9 }}>
      <Text style={[styles.label, { marginBottom: 1 }]}>every question, your answer & the key</Text>
      {intro ? <Text style={styles.revIntro}>{intro}</Text> : null}
      {items.map((q, i) => {
        const ua = q.picked;
        const ok = ua === q.answer;
        const skipped = ua == null;
        const isOpen = open === i;
        const border = ok ? `${ST.success}44` : skipped ? T.line : `${ST.danger}44`;
        return (
          <View key={i} style={[styles.revCard, { borderColor: border }]}>
            <Touchable
              accessibilityLabel={`Question ${i + 1}`}
              onPress={() => setOpen(isOpen ? null : i)}
              style={styles.revBtn}
            >
              <View
                style={[
                  styles.revStatus,
                  { backgroundColor: skipped ? T.surfaceAlt : ok ? ST.successSoft : ST.dangerSoft },
                ]}
              >
                {skipped ? (
                  <Text style={styles.revDash}>—</Text>
                ) : ok ? (
                  <Icon.check size={13} color={ST.success} strokeWidth={2.4} />
                ) : (
                  <Icon.x size={12} color={ST.danger} strokeWidth={2.4} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.revQ} numberOfLines={isOpen ? undefined : 1}>
                  <Text style={styles.revNum}>{i + 1}. </Text>
                  {isOpen ? '' : plainPreview(q.q)}
                </Text>
                <View style={styles.revMeta}>
                  {q.diff ? (
                    <View style={[styles.pill, { backgroundColor: diffBg(q.diff) }]}>
                      <Text style={[styles.pillText, { color: diffFg(q.diff) }]}>{q.diff}</Text>
                    </View>
                  ) : null}
                  {q.aimedAt != null ? (
                    <Text style={styles.revAimed}>aimed at {fmtTheta(q.aimedAt)}</Text>
                  ) : null}
                  {q.timeSec != null && q.classSec != null ? (
                    <Text
                      style={[styles.revAimed, { color: vsColor(q.timeSec, q.classSec, tone) }]}
                    >
                      {fmtMMSS(q.timeSec)}
                      {vsArrow(q.timeSec, q.classSec)} vs class {fmtMMSS(q.classSec)}
                    </Text>
                  ) : null}
                  <Text style={styles.revTopic}>{q.topic}</Text>
                  {q.bloom ? (
                    <View style={[styles.bloomPill, { backgroundColor: tone.soft }]}>
                      <Text style={[styles.bloomPillText, { color: tone.ink }]}>{q.bloom}</Text>
                    </View>
                  ) : null}
                  {q.time > 0 ? <Text style={styles.revTime}>{fmtT(q.time)}</Text> : null}
                  {/* Awarded mark: +X (green) correct · −Y (red) wrong · "Skipped" unanswered. */}
                  {skipped ? (
                    <Text style={styles.revSkip}>Skipped</Text>
                  ) : q.marksScored != null ? (
                    <Text style={[styles.revMark, { color: ok ? ST.success : ST.danger }]}>
                      {ok ? `+${fmtMark(q.marksScored)}` : fmtMark(q.marksScored)}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Icon.chevronDown size={15} color={T.muted} />
            </Touchable>
            {isOpen ? (
              <View style={styles.revBody}>
                {/* Rich (HTML/LaTeX) question bodies render faithfully via RichText; plain
                    markdown strings keep the lightweight MdText path. */}
                {isRichContent(q.q) ? (
                  <View style={styles.revBodyQRich}>
                    <RichText value={q.q} fontSize={13.5} />
                  </View>
                ) : (
                  <MdText value={q.q} style={styles.revBodyQ} />
                )}
                {/* FIXED-height boxes so an image load never reflows the expanded card. */}
                {q.qImg ? (
                  <Image source={{ uri: q.qImg }} style={styles.revImg} resizeMode="contain" />
                ) : null}
                <View style={{ gap: 6 }}>
                  {q.options.map((opt, k) => {
                    const isAns = k === q.answer;
                    const isYours = k === ua;
                    const bg = isAns ? ST.successSoft : isYours ? ST.dangerSoft : T.surfaceAlt;
                    const bd = isAns ? `${ST.success}55` : isYours ? `${ST.danger}55` : T.lineSoft;
                    return (
                      <View
                        key={k}
                        style={[styles.revOpt, { backgroundColor: bg, borderColor: bd }]}
                      >
                        {isRichContent(opt) ? (
                          <View style={styles.revOptTextRich}>
                            <RichText value={opt} fontSize={12.5} />
                          </View>
                        ) : (
                          <MdText value={opt} style={styles.revOptText} />
                        )}
                        {q.optionImgs?.[k] ? (
                          <Image
                            source={{ uri: q.optionImgs[k] }}
                            style={styles.revOptImg}
                            resizeMode="cover"
                          />
                        ) : null}
                        {isAns ? (
                          <Text style={[styles.revTag, { color: ST.success }]}>CORRECT</Text>
                        ) : isYours ? (
                          <Text style={[styles.revTag, { color: ST.danger }]}>YOUR PICK</Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
                {ua == null ? (
                  <Text style={styles.revNoAns}>You did not answer this question.</Text>
                ) : null}
                {q.sol || q.solImg ? (
                  <View
                    style={[
                      styles.solBox,
                      { backgroundColor: tone.soft, borderColor: `${tone.ink}26` },
                    ]}
                  >
                    <View style={styles.solHead}>
                      <Icon.bulb size={14} color={tone.solid} />
                      <Text style={[styles.solHeadText, { color: tone.ink }]}>Solution</Text>
                    </View>
                    {!q.sol ? null : isRichContent(q.sol) ? (
                      <RichText value={q.sol} fontSize={12.5} />
                    ) : (
                      <MdText value={q.sol} style={styles.solText} />
                    )}
                    {q.solImg ? (
                      <Image
                        source={{ uri: q.solImg }}
                        style={[styles.revImg, { marginBottom: 0, marginTop: q.sol ? 8 : 0 }]}
                        resizeMode="contain"
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  label: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  secL: {
    fontSize: 13.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 2,
    marginBottom: 12,
  },
  stat: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    // Tighter L/R padding so a wider value like "−1.50" fits on one line in the narrow grid card.
    paddingHorizontal: 9,
    flexGrow: 1,
    flexBasis: '18%',
    minWidth: 70,
  },
  statV: { fontSize: 19, fontFamily: FONTS.monoBold, color: T.ink, letterSpacing: -0.3 },
  statL: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: 3,
  },
  barTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 9,
    marginBottom: 5,
    alignItems: 'baseline',
  },
  barLabel: { flex: 1, minWidth: 0, fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  barSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  barPct: { fontSize: 11, fontFamily: FONTS.monoBold, minWidth: 32, textAlign: 'right' },
  barwrap: { height: 7, backgroundColor: T.surfaceAlt, borderRadius: 4, overflow: 'hidden' },
  callout: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  calloutText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  tabsWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.line },
  tabsRow: { gap: 7, paddingHorizontal: 13, paddingVertical: 11 },
  tabBtn: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  tabText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    color: T.ink,
    letterSpacing: -0.4,
    lineHeight: 23,
  },
  headSub: { fontSize: 11, color: T.muted, marginTop: 2 },
  headScore: { fontFamily: FONTS.monoBold, fontSize: 16, color: ORANGE.ink },
  headScoreSub: { fontSize: 9, color: T.mutedSoft, fontFamily: FONTS.mono },
  intRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  intIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intTitle: { fontSize: 14, fontFamily: FONTS.sansBold },
  intDesc: { fontSize: 12, color: T.muted, marginTop: 2, lineHeight: 17 },
  cleanText: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  // Proctoring-log card (matches the Submitted screen + subjective receipt).
  logHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  logTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  logCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  logDot: { width: 7, height: 7, borderRadius: 4 },
  logMsg: { flex: 1, fontSize: 12, color: T.muted },
  logAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  eventRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  eventDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  eventTxt: { fontSize: 12.5, color: T.ink },
  eventWhen: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  revCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 13, overflow: 'hidden' },
  revBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  revStatus: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revDash: { fontFamily: FONTS.mono, fontSize: 12, color: T.mutedSoft },
  revQ: { fontSize: 13, color: T.ink, fontFamily: FONTS.sansSemibold, lineHeight: 18 },
  revNum: { fontFamily: FONTS.monoBold, color: T.mutedSoft },
  revMeta: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' },
  pill: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999 },
  pillText: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  revTopic: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
  bloomPill: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 4 },
  bloomPillText: { fontSize: 9, fontFamily: FONTS.monoBold },
  revTime: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  revMark: { fontSize: 10, fontFamily: FONTS.monoBold },
  revSkip: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  revAimed: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  revIntro: { fontSize: 11.5, color: T.muted, lineHeight: 18, marginBottom: 2 },
  revBody: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  revBodyQ: { fontSize: 13.5, color: T.ink, lineHeight: 21, marginBottom: 10 },
  // Rich (RichText) variants keep the same layout box as the plain-text styles above:
  // the question keeps its bottom gap; the option cell keeps flex:1 so the CORRECT / YOUR
  // PICK tag still sits beside it.
  revBodyQRich: { marginBottom: 10 },
  revOptTextRich: { flex: 1 },
  revOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  revOptText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 17 },
  revTag: { fontSize: 9.5, fontFamily: FONTS.monoBold },
  revNoAns: { fontSize: 11.5, color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 9 },
  solBox: {
    marginTop: 11,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  solHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 },
  solHeadText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  solText: { fontSize: 12.5, color: T.ink, lineHeight: 19 },
  revImg: { width: '100%', height: 180, borderRadius: 8, marginBottom: 10 },
  revOptImg: { width: 40, height: 40, borderRadius: 6, backgroundColor: T.surfaceAlt },
});
