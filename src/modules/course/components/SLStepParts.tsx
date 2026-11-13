// Self-learning step-page building blocks — the prototype's shared pieces inside
// SelfLearnMobile: note, resultHead, bars, trend, reviewAnswers, ruleCard, pendingBox, plus the
// assessment intro's fact grid and "what happens after" list. Fed by real results (getResult)
// and coloured against the module's own pass mark / retest floor.
// ("What to try instead" suggestions are hidden on the web, so they're not ported — §21.)
import { useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from '../Icons';
import { fmtDur, fmtMarks, pctCol, pctRound, topicPct, type TopicScore } from '../selflearn/flow';
import type { SLResultItem } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { Bar, Ring } from './atoms';
import { mBody, mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import { SLRich } from './SLRich';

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
  /** 'buttons' / 'chips' → the prototype's bottom gap before them. */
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
          <Text style={styles.headPct}>{pctRound(pct)}%</Text>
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

// ───── Score bars by topic (prototype `bars`) ─────
export const SLBars = ({
  rows,
  heading,
  sub,
  pass,
  floor,
}: {
  rows: TopicScore[];
  heading: string;
  sub?: string | null;
  pass: number;
  floor: number;
}): JSX.Element => (
  <View style={slStyles.card}>
    <Text style={styles.h13}>{heading}</Text>
    {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    <View style={styles.barList}>
      {rows.map((r) => {
        const p = topicPct(r);
        const col = pctCol(p, pass, floor);
        return (
          <View key={r.name}>
            <View style={styles.barHead}>
              <Text style={styles.barLabel}>{r.name}</Text>
              <Text style={[styles.barVal, { color: col }]}>
                {fmtMarks(r.correct)}/{fmtMarks(r.total)}
              </Text>
            </View>
            <View>
              <Bar value={p} color={col} height={6} track={T.surfaceAlt} />
              <View pointerEvents="none" style={[styles.passTick, { left: `${pass}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
    <Text style={styles.tickNote}>The faint tick marks the {pass}% pass mark.</Text>
  </View>
);

// ───── Attempts trend (prototype `trend`) ─────
export const SLTrend = ({
  atts,
  pass,
  floor,
}: {
  atts: { pct: number; label: string }[];
  pass: number;
  floor: number;
}): JSX.Element => {
  const [w, setW] = useState(0);
  const passY = pass * TREND_PX;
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
        <Text style={[styles.passLabel, { bottom: passY + 3 }]}>PASS {pass}%</Text>
        {atts.map((a, k) => (
          <View key={k} style={styles.trendCol}>
            <Text style={[styles.trendPct, { color: pctCol(a.pct, pass, floor) }]}>
              {pctRound(a.pct)}%
            </Text>
            <View
              style={[
                styles.trendBar,
                {
                  height: Math.max(4, a.pct * TREND_PX),
                  backgroundColor: pctCol(a.pct, pass, floor),
                },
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
            {a.label}
          </Text>
        ))}
      </View>
    </View>
  );
};

// ───── "Review your N answers" (fed by getResult items, option by option like the web) ─────

const hasResponse = (it: SLResultItem): boolean => {
  const r = it.response;
  return (
    !!r &&
    ((r.option_ids?.length ?? 0) > 0 ||
      (r.value ?? '').trim() !== '' ||
      (r.text ?? '').trim() !== '' ||
      (r.code ?? '').trim() !== '')
  );
};

/** A skipped question can come back as null, {} or {option_ids: []} — all "Not answered". */
export const itemOutcome = (it: SLResultItem): 'skipped' | 'correct' | 'partial' | 'wrong' => {
  if (!hasResponse(it)) return 'skipped';
  if (it.is_correct === true) return 'correct';
  const m = it.marks_awarded ?? 0;
  return m > 0 && m < it.max_marks ? 'partial' : 'wrong';
};
const OUTCOME: Record<
  ReturnType<typeof itemOutcome>,
  { label: string; color: string; icon: 'todo' | 'done' | 'warn' | 'fail' }
> = {
  skipped: { label: 'Not answered', color: T.muted, icon: 'todo' },
  correct: { label: 'Correct', color: ST.success, icon: 'done' },
  partial: { label: 'Partially correct', color: ST.warning, icon: 'warn' },
  wrong: { label: 'Incorrect', color: ST.danger, icon: 'fail' },
};

export const SLReviewAnswers = ({
  items,
  revealed,
  tone,
  defaultOpen = false,
}: {
  items: SLResultItem[];
  revealed: boolean;
  tone: Tone;
  defaultOpen?: boolean;
}): JSX.Element | null => {
  const [open, setOpen] = useState(defaultOpen);
  if (!items.length) return null;
  const Chev = open ? Icon.chevronUp : Icon.chevronDown;
  return (
    <View style={[slStyles.card, styles.reviewCard]}>
      <Touchable
        accessibilityLabel={`Review your ${items.length} answers`}
        onPress={() => setOpen((v) => !v)}
        style={styles.reviewToggle}
      >
        <Text style={styles.h13}>Review your {items.length} answers</Text>
        <Chev size={15} color={T.muted} />
      </Touchable>
      {open ? (
        <View style={styles.reviewList}>
          {!revealed ? (
            <Text style={[styles.reviewExplain, { marginBottom: 6 }]}>
              Correct answers are hidden for this activity.
            </Text>
          ) : null}
          {items.map((it, n) => {
            const o = OUTCOME[itemOutcome(it)];
            const topic = it.meta?.topic_name || it.question?.topics?.[0]?.name;
            // Correct answers follow the activity's reveal rule — never because of an auto-submit
            // or a stray key in the payload (ISS_067).
            const key = revealed ? it.answer_key : null;
            const correctIds = new Set(key?.option_ids ?? []);
            const mine = new Set(it.response?.option_ids ?? []);
            const options = it.question?.options ?? [];
            const explain = it.solution?.text || key?.explanation;
            return (
              <View key={`${it.pl_question_id}-${it.seq_no}`} style={styles.reviewRow}>
                <SLStepIcon state={o.icon} tone={tone} size={18} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.reviewHead}>
                    <Text style={mk(T.mutedSoft)}>Question {n + 1}</Text>
                    <Text style={[mk(o.color), { flexShrink: 0 }]}>{o.label}</Text>
                  </View>
                  {topic ? (
                    <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>{topic}</Text>
                  ) : null}
                  <SLRich html={it.question?.text} style={styles.reviewQ} />
                  {options.length ? (
                    <View style={styles.reviewOpts}>
                      {options.map((opt, k) => {
                        const right = correctIds.has(opt.id);
                        const chosen = mine.has(opt.id);
                        const wrong = chosen && correctIds.size > 0 && !right;
                        return (
                          <View
                            key={opt.id}
                            style={[
                              styles.reviewOpt,
                              right
                                ? { borderColor: ST.success, backgroundColor: ST.successSoft }
                                : wrong
                                  ? { borderColor: ST.danger, backgroundColor: ST.dangerSoft }
                                  : chosen
                                    ? { borderColor: tone.solid, backgroundColor: tone.soft }
                                    : null,
                            ]}
                          >
                            <Text style={styles.reviewLetter}>{String.fromCharCode(65 + k)}</Text>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <SLRich html={opt.text} style={styles.reviewOptText} />
                              {chosen || right ? (
                                <Text
                                  style={[
                                    styles.reviewTag,
                                    { color: right ? ST.success : wrong ? ST.danger : T.muted },
                                  ]}
                                >
                                  {chosen && right
                                    ? 'Your answer · Correct'
                                    : right
                                      ? 'Correct answer'
                                      : 'Your answer'}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.reviewMine}>
                      Yours: <B color={o.color}>{it.response?.value?.trim() || 'Not answered'}</B>
                      {key?.accepted_values?.length ? (
                        <>
                          {' '}
                          · Accepted: <B>{key.accepted_values.join(' or ')}</B>
                        </>
                      ) : null}
                    </Text>
                  )}
                  {revealed && explain ? (
                    <SLRich html={explain} style={styles.reviewExplain} />
                  ) : null}
                  {it.time_spent_sec > 0 ? (
                    <Text style={[styles.reviewTag, { color: T.mutedSoft, marginTop: 4 }]}>
                      {fmtDur(it.time_spent_sec)} on this question
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

// ───── Facilitator review requested (prototype `pendingBox`) ─────
export const SLPendingBox = ({ count, fac }: { count: number; fac: string }): JSX.Element => (
  <View style={styles.pending}>
    <View style={styles.pendingHead}>
      <Icon.clock size={14} color={ST.warning} />
      <Text style={styles.h13}>Review requested</Text>
    </View>
    <Text style={[mBody(12), { marginTop: 3 }]}>
      Sent to {fac} with your {count} attempts and catch-up history. You’ll hear back here and in
      notifications.
    </Text>
  </View>
);

// ───── Assessment intro: icon + title + fact grid ─────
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
  heading = 'What happens after',
}: {
  rows: [string, string, string][];
  foot?: string;
  heading?: string;
}): JSX.Element => (
  <View style={slStyles.card}>
    <Text style={[mk(T.muted), { marginBottom: 2 }]}>{heading}</Text>
    {rows.map(([k, v, col]) => (
      <View key={k + v} style={styles.outRow}>
        <View style={[styles.outDot, { backgroundColor: col }]} />
        <Text style={styles.outKey}>{k}</Text>
        <Text style={styles.outText}>{v}</Text>
      </View>
    ))}
    {foot ? <Text style={styles.outFoot}>{foot}</Text> : null}
  </View>
);

/** Full-width 44px button (prototype `fullBtn`). */
export const FullBtn = ({
  label,
  color,
  onPress,
  ghost,
  leading,
  disabled,
}: {
  label: string;
  color: string;
  onPress: () => void;
  ghost?: boolean;
  leading?: ComponentType<IconProps>;
  disabled?: boolean;
}): JSX.Element =>
  ghost ? (
    <SLGhost
      label={label}
      h={44}
      fs={13.5}
      onPress={onPress}
      disabled={disabled}
      style={{ width: '100%' }}
    />
  ) : (
    <SLButton
      label={label}
      color={color}
      h={44}
      fs={13.5}
      leading={leading}
      onPress={onPress}
      disabled={disabled}
      style={{ width: '100%' }}
    />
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
  reviewHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  reviewOpts: { gap: 6, marginTop: 8 },
  reviewOpt: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  reviewLetter: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted, marginTop: 1 },
  reviewOptText: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  reviewTag: { fontSize: 10.5, fontFamily: FONTS.sansSemibold, marginTop: 2 },
  reviewQ: { fontSize: 12.5, lineHeight: 18, fontFamily: FONTS.sansSemibold, color: T.ink },
  reviewMine: { fontSize: 12, fontFamily: FONTS.sans, color: T.ink, marginTop: 4 },
  reviewExplain: {
    fontSize: 11.5,
    lineHeight: 17,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginTop: 3,
  },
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
});
