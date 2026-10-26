// Self-learning step-page building blocks — 1:1 with the prototype's shared pieces inside
// SelfLearnMobile: note, resultHead, bars, trend, reviewAnswers, suggestionCard, ruleCard,
// pendingBox, plus the assessment intro's fact grid and "what happens after" list.
import { useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from '../Icons';
import { pctCol, SL_RULES, topicPct } from '../selflearn/engine';
import type { SLAttempt, SLQuestion, SLScore, SLSuggestionKey } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { Bar, Ring } from './atoms';
import { mBody, mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';

/** Trend chart scale: px per percentage point (prototype `pct * 0.74`). */
const TREND_PX = 0.74;

// ───── Inline note box (prototype `note`) ─────
export const SLNote = ({
  bg,
  bd,
  children,
}: {
  bg: string;
  bd: string;
  children: ReactNode;
}): JSX.Element => (
  <View style={[styles.note, { backgroundColor: bg, borderColor: bd }]}>
    <Text style={styles.noteText}>{children}</Text>
  </View>
);
export const B = ({ children, color }: { children: ReactNode; color?: string }): JSX.Element => (
  <Text style={{ fontFamily: FONTS.sansBold, color: color ?? T.ink }}>{children}</Text>
);

// ───── Card with a tinted background (prototype `ruleCard`) ─────
export const SLRuleCard = ({
  bg,
  bd,
  children,
}: {
  bg: string;
  bd: string;
  children: ReactNode;
}): JSX.Element => (
  <View style={[slStyles.card, { backgroundColor: bg, borderColor: bd }]}>{children}</View>
);
export const RuleTitle = ({
  children,
  size = 13,
}: {
  children: ReactNode;
  size?: number;
}): JSX.Element => (
  <Text style={{ fontSize: size, fontFamily: FONTS.sansBold, color: T.ink }}>{children}</Text>
);
export const RuleBody = ({
  children,
  last,
}: {
  children: ReactNode;
  /** true → the prototype's `marginTop: 3` only; false → `3 0 10/12` before buttons. */
  last?: 'end' | 'buttons' | 'chips';
}): JSX.Element => (
  <Text
    style={[
      mBody(12),
      {
        color: T.ink,
        marginTop: 3,
        marginBottom: last === 'buttons' ? 12 : last === 'chips' ? 10 : 0,
      },
    ]}
  >
    {children}
  </Text>
);

// ───── Result header (prototype `resultHead`) ─────
export const SLResultHead = ({
  pct,
  ring,
  kicker,
  kickIcon,
  kickColor,
  title,
  text,
  sub,
  tone,
}: {
  pct: number;
  ring: string;
  kicker: string;
  /** The stuck triangle in front of the kicker. */
  kickIcon?: boolean;
  kickColor: string;
  title: string;
  text?: string;
  sub?: string;
  tone: Tone;
}): JSX.Element => (
  <View style={slStyles.card}>
    <View style={styles.headRow}>
      <Ring value={pct} size={70} stroke={7} color={ring} track={T.surfaceAlt}>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headPct}>{pct}%</Text>
          {sub ? <Text style={styles.headSub}>{sub}</Text> : null}
        </View>
      </Ring>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.kickRow}>
          {kickIcon ? <SLStepIcon state="stuck" tone={tone} size={13} /> : null}
          <Text style={mk(kickColor)}>{kicker}</Text>
        </View>
        <Text style={[mTitle(17), { marginTop: 4 }]}>{title}</Text>
      </View>
    </View>
    {text ? <Text style={[mBody(), { marginTop: 11 }]}>{text}</Text> : null}
  </View>
);

// ───── Score bars by topic / unit (prototype `bars`) ─────
export const SLBars = ({
  rows,
  heading,
  sub,
}: {
  rows: [string, SLScore][];
  heading: string;
  sub?: string | null;
}): JSX.Element => (
  <View style={slStyles.card}>
    <Text style={styles.h13}>{heading}</Text>
    {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    <View style={styles.barList}>
      {rows.map(([label, v]) => {
        const p = topicPct(v) ?? 0;
        const col = pctCol(p);
        return (
          <View key={label}>
            <View style={styles.barHead}>
              <Text style={styles.barLabel}>{label}</Text>
              <Text style={[styles.barVal, { color: col }]}>
                {v[0]}/{v[1]}
              </Text>
            </View>
            <View>
              <Bar value={p} color={col} height={6} track={T.surfaceAlt} />
              <View pointerEvents="none" style={[styles.passTick, { left: `${SL_RULES.pass}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
    <Text style={styles.tickNote}>The faint tick marks the {SL_RULES.pass}% pass mark.</Text>
  </View>
);

// ───── Attempts trend (prototype `trend`) ─────
export const SLTrend = ({
  atts,
  labelOf,
}: {
  atts: SLAttempt[];
  labelOf: (a: SLAttempt) => string;
}): JSX.Element => {
  const [w, setW] = useState(0);
  const passY = SL_RULES.pass * TREND_PX;
  return (
    <View style={slStyles.card}>
      <Text style={[styles.h13, { marginBottom: 12 }]}>Your attempts</Text>
      <View style={styles.trend} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {/* 1.5px dashed pass line — an SVG line (RN can't dash a single border side). */}
        <View pointerEvents="none" style={[styles.passLine, { bottom: passY }]}>
          {w > 0 ? (
            <Svg width={w} height={2}>
              <Line
                x1={0}
                y1={1}
                x2={w}
                y2={1}
                stroke={ST.success}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            </Svg>
          ) : null}
        </View>
        <Text style={[styles.passLabel, { bottom: passY + 3 }]}>PASS {SL_RULES.pass}%</Text>
        {atts.map((a, k) => (
          <View key={k} style={styles.trendCol}>
            <Text style={[styles.trendPct, { color: pctCol(a.pct) }]}>{a.pct}%</Text>
            <View
              style={[
                styles.trendBar,
                { height: Math.max(4, a.pct * TREND_PX), backgroundColor: pctCol(a.pct) },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.trendLabels}>
        {atts.map((a, k) => (
          <Text key={k} style={styles.trendLabel}>
            #{k + 1}
            {'\n'}
            {labelOf(a)}
          </Text>
        ))}
      </View>
    </View>
  );
};

// ───── "Review your N answers" (prototype `reviewAnswers`) ─────
export const SLReviewAnswers = ({
  a,
  findQ,
  tone,
}: {
  a: SLAttempt;
  findQ: (id: string) => SLQuestion | undefined;
  tone: Tone;
}): JSX.Element | null => {
  const [open, setOpen] = useState(false);
  if (!a.qids.length) return null;
  const Chev = open ? Icon.chevronUp : Icon.chevronDown;
  return (
    <View style={[slStyles.card, styles.reviewCard]}>
      <Touchable
        accessibilityLabel={`Review your ${a.total} answers`}
        onPress={() => setOpen((v) => !v)}
        style={styles.reviewToggle}
      >
        <Text style={styles.h13}>Review your {a.total} answers</Text>
        <Chev size={15} color={T.muted} />
      </Touchable>
      {open ? (
        <View style={styles.reviewList}>
          {a.qids.map((id, j) => {
            const q = findQ(id);
            if (!q) return null;
            const mine = a.answers[j];
            const ok = mine === q.answer;
            return (
              <View key={`${id}-${j}`} style={styles.reviewRow}>
                <SLStepIcon state={ok ? 'done' : 'fail'} tone={tone} size={18} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>{q.topic}</Text>
                  <Text style={styles.reviewQ}>{q.q}</Text>
                  <Text style={styles.reviewMine}>
                    Yours:{' '}
                    <B color={ok ? ST.success : ST.danger}>
                      {mine != null ? q.options[mine] : 'Not answered'}
                    </B>
                    {!ok ? (
                      <>
                        {' '}
                        · Correct: <B>{q.options[q.answer]}</B>
                      </>
                    ) : null}
                  </Text>
                  <Text style={styles.reviewExplain}>{q.explain}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

// ───── "What to try instead" (prototype suggestionList + suggestionCard) ─────
export interface SLSuggestion {
  k: SLSuggestionKey;
  icon: ComponentType<IconProps>;
  title: string;
  desc: string;
  cta: string;
  msg: string;
  /** Opens the alternate-explanation video. */
  open?: boolean;
}

export const suggestionList = (topic: string, count: number, fac: string): SLSuggestion[] => [
  {
    k: 'ai',
    icon: Icon.sparkles,
    title: 'Work through your mistakes with Sastra AI',
    desc: `A guided session with all ${count} attempts attached, one missed question at a time.`,
    cta: 'Start',
    msg: 'Guided session finished',
  },
  {
    k: 'doubt',
    icon: Icon.help,
    title: `Raise a doubt to ${fac}`,
    desc: 'Your attempts and catch-up history go with it.',
    cta: 'Raise',
    msg: `Doubt sent to ${fac}`,
  },
  {
    k: 'peer',
    icon: Icon.users,
    title: 'Study with a peer mentor',
    desc: `A classmate who cleared ${topic} recently, for 20 minutes.`,
    cta: 'Request',
    msg: 'Peer mentor request sent',
  },
  {
    k: 'alt',
    icon: Icon.play,
    title: 'Try a different explanation',
    desc: `A short video on ${topic} that comes at it differently from the deck.`,
    cta: 'Watch',
    msg: 'Marked as watched',
    open: true,
  },
  {
    k: 'break',
    icon: Icon.clock,
    title: 'Take a break and come back',
    desc: 'Spacing it out often works better than another attempt today. We’ll remind you in two days.',
    cta: 'Remind me',
    msg: 'Reminder set for two days from now',
  },
];

export const SLSuggestionCard = ({
  sugg,
  doneMap,
  bonusUsed,
  onDo,
  tone,
}: {
  sugg: SLSuggestion[];
  doneMap: Partial<Record<SLSuggestionKey, boolean>>;
  bonusUsed: boolean;
  onDo: (g: SLSuggestion) => void;
  tone: Tone;
}): JSX.Element => (
  <View style={slStyles.card}>
    <Text style={styles.h13}>What to try instead</Text>
    <Text style={[styles.sub, { marginBottom: 4, lineHeight: 17 }]}>
      {bonusUsed
        ? 'These still help, whatever happens next.'
        : 'Finish any one of these to unlock one more attempt.'}
    </Text>
    {sugg.map((g) => {
      const done = !!doneMap[g.k];
      const GI = g.icon;
      return (
        <View key={g.k} style={styles.sugRow}>
          <View style={[styles.sugIcon, { backgroundColor: done ? ST.successSoft : tone.soft }]}>
            {done ? (
              <Icon.check size={15} color={ST.success} />
            ) : (
              <GI size={15} color={tone.solid} />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sugTitle}>{g.title}</Text>
            <Text style={styles.sugDesc}>{g.desc}</Text>
          </View>
          {done ? (
            <View style={styles.sugDone}>
              <Icon.check size={12} color={ST.success} />
              <Text style={styles.sugDoneText}>Done</Text>
            </View>
          ) : (
            <SLGhost label={g.cta} h={32} fs={12} onPress={() => onDo(g)} />
          )}
        </View>
      );
    })}
  </View>
);

// ───── Facilitator review requested (prototype `pendingBox`) ─────
export const SLPendingBox = ({
  count,
  fac,
  onGrant,
  onMove,
  nextLabel,
}: {
  count: number;
  fac: string;
  onGrant: () => void;
  onMove?: (() => void) | null;
  nextLabel?: string | null;
}): JSX.Element => (
  <View style={styles.pending}>
    <View style={styles.pendingHead}>
      <Icon.clock size={14} color={ST.warning} />
      <Text style={styles.h13}>Review requested</Text>
    </View>
    <Text style={[mBody(12), { marginTop: 3, marginBottom: __DEV__ ? 10 : 0 }]}>
      Sent to {fac} with your {count} attempts and catch-up history. You’ll get a notification when
      they reply.
    </Text>
    {/* ⚠️ MOCK: the facilitator's reply comes from the backend; __DEV__ simulates it. */}
    {__DEV__ ? (
      <View style={styles.devBox}>
        <Text style={[mk(T.mutedSoft), { marginBottom: 7 }]}>Prototype · facilitator response</Text>
        <View style={styles.devRow}>
          <SLGhost label="Grants one more attempt" h={30} fs={11.5} onPress={onGrant} />
          {onMove ? (
            <SLGhost
              label={`Moves you on${nextLabel ? ` to ${nextLabel}` : ''}`}
              h={30}
              fs={11.5}
              onPress={onMove}
            />
          ) : null}
        </View>
      </View>
    ) : null}
  </View>
);

// ───── Assessment intro: icon + title + 2×2 fact grid ─────
export const SLIntroCard = ({
  icon: Ic,
  iconTone,
  title,
  facts,
}: {
  icon: ComponentType<IconProps>;
  iconTone: Tone;
  title: string;
  facts: [string, string][];
}): JSX.Element => (
  <View style={slStyles.card}>
    <View style={[styles.introIcon, { backgroundColor: iconTone.soft }]}>
      <Ic size={19} color={iconTone.solid} />
    </View>
    <Text style={[mTitle(20), { marginTop: 12, marginBottom: 12 }]}>{title}</Text>
    <View style={styles.grid}>
      {facts.map(([k, v]) => (
        <View key={k} style={styles.cell}>
          <Text style={mk(T.mutedSoft)}>{k}</Text>
          <Text style={styles.cellVal}>{v}</Text>
        </View>
      ))}
    </View>
  </View>
);

/** "What happens after" — [key, text, color] rows + a footnote. */
export const SLOutcomes = ({
  rows,
  foot,
}: {
  rows: [string, string, string][];
  foot: string;
}): JSX.Element => (
  <View style={slStyles.card}>
    <Text style={[mk(T.muted), { marginBottom: 2 }]}>What happens after</Text>
    {rows.map(([k, v, col]) => (
      <View key={k} style={styles.outRow}>
        <View style={[styles.outDot, { backgroundColor: col }]} />
        <Text style={styles.outKey}>{k}</Text>
        <Text style={styles.outText}>{v}</Text>
      </View>
    ))}
    <Text style={styles.outFoot}>{foot}</Text>
  </View>
);

/** Full-width 44px button (prototype `fullBtn`). */
export const FullBtn = ({
  label,
  color,
  onPress,
  ghost,
  leading,
}: {
  label: string;
  color: string;
  onPress: () => void;
  ghost?: boolean;
  leading?: ComponentType<IconProps>;
}): JSX.Element =>
  ghost ? (
    <SLGhost label={label} h={44} fs={13.5} onPress={onPress} style={{ width: '100%' }} />
  ) : (
    <SLButton
      label={label}
      color={color}
      h={44}
      fs={13.5}
      leading={leading}
      onPress={onPress}
      style={{ width: '100%' }}
    />
  );

export const OrHint = (): JSX.Element => (
  <Text style={styles.orHint}>Or finish a suggestion to unlock one more attempt.</Text>
);

const styles = StyleSheet.create({
  note: { borderWidth: 1, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 12 },
  noteText: { fontSize: 12, lineHeight: 18, fontFamily: FONTS.sans, color: T.ink },
  h13: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  sub: { fontSize: 11.5, fontFamily: FONTS.sans, color: T.muted, marginTop: 2 },
  // result head (ring 70, gap 14)
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headPct: { fontFamily: FONTS.monoBold, fontSize: 15.5, color: T.ink, lineHeight: 16 },
  headSub: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft, marginTop: 3 },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // bars
  barList: { gap: 11, marginTop: 12 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 5 },
  barLabel: { flex: 1, minWidth: 0, fontSize: 12.5, fontFamily: FONTS.sans, color: T.ink },
  barVal: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  passTick: {
    position: 'absolute',
    top: -3,
    width: 2,
    height: 12,
    backgroundColor: T.ink,
    opacity: 0.2,
  },
  tickNote: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft, marginTop: 10 },
  // trend (height 92, gap 10, 44px columns)
  trend: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    height: 92,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  passLine: { position: 'absolute', left: 0, right: 0, height: 2 },
  passLabel: {
    position: 'absolute',
    right: 0,
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: ST.success,
  },
  trendCol: { width: 44, alignItems: 'center', gap: 3 },
  trendPct: { fontFamily: FONTS.monoBold, fontSize: 11 },
  trendBar: { width: 26, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  trendLabels: { flexDirection: 'row', gap: 10, paddingTop: 6 },
  trendLabel: {
    width: 44,
    textAlign: 'center',
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: FONTS.sans,
    color: T.muted,
  },
  // review answers (card padding 0; toggle 14/15)
  reviewCard: { paddingVertical: 0, paddingHorizontal: 0 },
  reviewToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  reviewList: { paddingHorizontal: 15, paddingBottom: 6 },
  reviewRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  reviewQ: { fontSize: 12.5, lineHeight: 18, fontFamily: FONTS.sansSemibold, color: T.ink },
  reviewMine: { fontSize: 12, fontFamily: FONTS.sans, color: T.ink, marginTop: 4 },
  reviewExplain: {
    fontSize: 11.5,
    lineHeight: 17,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginTop: 3,
  },
  // suggestions
  sugRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  sugIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sugTitle: { fontSize: 12.5, lineHeight: 16, fontFamily: FONTS.sansSemibold, color: T.ink },
  sugDesc: { fontSize: 11, lineHeight: 15, fontFamily: FONTS.sans, color: T.muted, marginTop: 2 },
  sugDone: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sugDoneText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: ST.success },
  // pending review
  pending: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  pendingHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  devBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 9,
  },
  devRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // intro
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  cellVal: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 },
  // outcomes (rows padding 9/0, top hairline; key column 56)
  outRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  outDot: { width: 8, height: 8, borderRadius: 3, marginTop: 5 },
  outKey: { width: 56, fontFamily: FONTS.monoBold, fontSize: 11, color: T.ink, lineHeight: 18 },
  outText: { flex: 1, fontSize: 12, lineHeight: 18, fontFamily: FONTS.sans, color: T.muted },
  outFoot: {
    fontSize: 11,
    lineHeight: 17,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    marginTop: 8,
  },
  orHint: { fontSize: 11.5, fontFamily: FONTS.sans, color: T.muted, textAlign: 'center' },
});
