// Self-learning PATH — the landing view: plum hero, the "Up next" card, the review list,
// the unit timeline, the course-end node and the facilitator card. 1:1 with the
// prototype's pathView / heroCard / unitNode / courseEndNode.
import { Fragment, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import {
  allCleared,
  budget,
  defaultStep,
  deckItemId,
  finalBudget,
  finalLeft,
  finalPending,
  learnItems,
  nextUp,
  slJoin,
  SL_RULES,
  unitLearned,
  unitMeta,
} from '../selflearn/engine';
import type { SLCourse, SLState, SLStep, SLUnit, SLUnitState } from '../selflearn/types';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';
import { Avatar, Bar, GradientBg, Ring } from './atoms';
import {
  mBody,
  mk,
  mTitle,
  PctChip,
  SLButton,
  SLStepIcon,
  slStyles,
  type SLIconState,
} from './SLAtoms';

const SAFE: Tone = { solid: ST.success, ink: ST.success, soft: ST.successSoft };
const WARN: Tone = { solid: ST.warning, ink: ST.warning, soft: ST.warningSoft };
const DANG: Tone = { solid: ST.danger, ink: ST.danger, soft: ST.dangerSoft };

export const facultyInitials = (fac: string): string =>
  fac
    .replace('Dr. ', '')
    .split(' ')
    .map((w) => w[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();

export interface PathViewProps {
  course: SLCourse;
  state: SLState;
  tone: Tone;
  code?: string | null;
  insets: EdgeInsets;
  onExit: () => void;
  /** Open a step (default step of the unit when omitted); `back` = where its player returns. */
  go: (ui: number, step?: SLStep | null, back?: 'path' | 'final') => void;
  openStep: (ui: number, step: SLStep) => void;
  goUnit: (ui: number) => void;
  goFinal: (step?: SLStep) => void;
  retryCarried: (ui: number) => void;
  onRules: () => void;
  onAsk: () => void;
  /** __DEV__ only — the prototype-controls sheet. */
  onDemo?: () => void;
}

export const PathView = (p: PathViewProps): JSX.Element => {
  const { course: cu, state: S, tone, insets } = p;
  const N = cu.units.length;
  const fac = cu.faculty;
  const [hero, setHero] = useState({ w: 0, h: 0 });
  const cleared = S.units.filter((u) => u.status === 'cleared').length;

  return (
    <>
      <View
        style={[styles.hero, { paddingTop: insets.top + 12 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHero((h) => (h.w === width && h.h === height ? h : { w: width, h: height }));
        }}
      >
        <GradientBg width={hero.w} height={hero.h} tone={tone} id="sl-hero" />
        <View style={styles.heroRow}>
          <Touchable
            accessibilityLabel="Back to the course page"
            onPress={p.onExit}
            style={styles.heroBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.heroKickRow}>
              <Icon.route size={11} color="#fff" />
              <Text style={styles.heroKick} numberOfLines={1}>
                Self-learning{p.code ? ` · ${p.code}` : ''}
              </Text>
            </View>
            <Text style={styles.heroName} numberOfLines={1}>
              {cu.name}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="How self-learning works"
            onPress={p.onRules}
            style={styles.heroBtn}
          >
            <Icon.info size={16} color="#fff" />
          </Touchable>
          <Ring
            value={N ? (cleared / N) * 100 : 0}
            size={48}
            stroke={5}
            color="#fff"
            track="rgba(255,255,255,0.3)"
          >
            <Text style={styles.ringText}>
              {cleared}/{N}
            </Text>
          </Ring>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[slStyles.stack, { paddingBottom: 24 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <HeroCard {...p} />

        {S.review.length > 0 ? (
          <View style={[slStyles.card, styles.reviewCard]}>
            <View style={styles.reviewHead}>
              <View style={styles.reviewIcon}>
                <Icon.flag size={13} color={ST.warning} />
              </View>
              <Text style={styles.h13}>Review list</Text>
              <Text style={styles.reviewCount}>· {S.review.length}</Text>
            </View>
            {S.review.map((r) => {
              const cuu = cu.units[r.unit];
              if (!cuu) return null;
              const id = deckItemId(cuu, r.topic);
              return (
                <Touchable
                  key={`${r.unit}|${r.topic}`}
                  accessibilityLabel={`Review ${r.topic}`}
                  onPress={() => p.go(r.unit, id ? `learn:${id}` : null, 'path')}
                  style={styles.reviewRow}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.reviewTopic}>{r.topic}</Text>
                    <Text style={styles.reviewWhy}>
                      Unit {r.unit + 1} · {r.why}
                    </Text>
                  </View>
                  <Text style={[styles.reviewGo, { color: tone.ink }]}>Review →</Text>
                </Touchable>
              );
            })}
          </View>
        ) : null}

        <View>
          <View style={styles.pathHead}>
            <Text style={styles.h13}>Your path</Text>
            <Text style={styles.pathSub}>· {N} units, in order</Text>
          </View>
          {cu.units.map((cuu, i) => (
            <UnitNode key={cuu.unitId} cuu={cuu} u={S.units[i] as SLUnitState} i={i} {...p} />
          ))}
          <CourseEndNode {...p} />
        </View>

        <View style={[slStyles.card, styles.helpCard]}>
          <Avatar initials={facultyInitials(fac)} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.helpTitle}>Stuck on something?</Text>
            <Text style={styles.helpBody}>
              Ask Sastra AI from any card. {fac} answers doubts and reviews.
            </Text>
          </View>
          <Touchable accessibilityLabel="Ask" onPress={p.onAsk} style={styles.askBtn}>
            <Icon.sparkles size={13} color={tone.solid} />
            <Text style={styles.askText}>Ask</Text>
          </Touchable>
        </View>

        {p.onDemo ? (
          <Touchable
            accessibilityLabel="Prototype controls"
            onPress={p.onDemo}
            style={styles.demoPill}
          >
            <Icon.layers size={13} color={T.muted} />
            <Text style={styles.demoText}>Prototype controls</Text>
          </Touchable>
        ) : null}
      </ScrollView>
    </>
  );
};

// ───── "Up next" hero card ─────

const HeroCard = (p: PathViewProps): JSX.Element => {
  const { course: cu, state: S, tone } = p;
  const N = cu.units.length;
  const fac = cu.faculty;
  const nx = nextUp(cu, S);
  const u = S.units[nx.ui] as SLUnitState;
  const cuu = cu.units[nx.ui] as SLUnit;
  const items = learnItems(cuu);
  const learned = items.filter((it) => u.learned[it.id]).length;
  const F = S.final;
  const nextUnitLabel = nx.ui + 1 < N ? `Unit ${nx.ui + 2}` : 'the course-end assessment';

  let kicker = `Up next · Unit ${cuu.no} of ${N}`;
  let title = '';
  let sub = '';
  let label = 'Continue';
  let act = (): void => p.go(nx.ui, nx.step);
  let accent = tone;
  let strip = true;

  if (nx.kind === 'learn') {
    const it = items.find((x) => `learn:${x.id}` === nx.step);
    title = it?.title ?? '';
    sub = `${it?.sub ?? ''} · ${learned} of ${items.length} done in ${cuu.name}`;
    label = learned ? 'Continue learning' : 'Start the unit';
  } else if (nx.kind === 'practice') {
    title = 'Practice set';
    sub = '4 questions with instant feedback. Not marked, and it doesn’t use an attempt.';
    label = 'Start practice';
  } else if (nx.kind === 'assess') {
    title = `Unit ${cuu.no} assessment`;
    sub = `6 questions. ${SL_RULES.pass}% clears ${cuu.name} and opens ${nextUnitLabel}.`;
    label = 'Take the assessment';
  } else if (nx.kind === 'retest') {
    accent = WARN;
    kicker = `Retest · Unit ${cuu.no}`;
    title = `Focused retest on ${slJoin(u.weak)}`;
    sub = `4 new questions on what you missed. Attempt ${u.attempts.length + 1} of ${budget(u)}.`;
    label = 'Start retest';
  } else if (nx.kind === 'catchup') {
    const k = Number((nx.step ?? '').split(':')[1]);
    const steps = u.remediation?.steps ?? [];
    accent = WARN;
    kicker = `Catch-up · Unit ${cuu.no} · step ${k + 1} of ${steps.length}`;
    title = steps[k]?.title ?? '';
    sub = 'Built from the topics you missed. A reassessment with new questions follows.';
    label = 'Continue catch-up';
  } else if (nx.kind === 'reassess') {
    accent = WARN;
    kicker = `Reassessment · Unit ${cuu.no}`;
    title = `Unit ${cuu.no} reassessment`;
    sub = `New questions across the unit. Attempt ${u.attempts.length + 1} of ${budget(u)}.`;
    label = 'Start reassessment';
  } else if (nx.kind === 'stuck') {
    accent = DANG;
    kicker = `${S.policy === 'block' ? 'Blocked' : 'Stuck'} · Unit ${cuu.no}`;
    title = `Unit ${cuu.no} needs a different approach`;
    sub =
      S.policy === 'block'
        ? `${u.attempts.length} attempts without clearing. ${nextUnitLabel[0]?.toUpperCase()}${nextUnitLabel.slice(1)} stays closed until this unit is cleared or ${fac} reviews it.`
        : `${u.attempts.length} attempts without clearing. See what to try next, or move on and come back to it.`;
    label = 'See what to try next';
  } else if (nx.kind === 'carried') {
    accent = DANG;
    strip = false;
    kicker = `Moved on · Unit ${cuu.no}`;
    title = `Unit ${cuu.no} is still not cleared`;
    sub = 'Every other unit is done. The course-end assessment opens once this one is cleared.';
    label = u.next === 'reassess' ? 'Take the reassessment' : 'Retry the unit';
    act = () => (u.next === 'reassess' ? p.openStep(nx.ui, 'reassess') : p.retryCarried(nx.ui));
  } else if (nx.kind === 'final') {
    accent = SAFE;
    strip = false;
    kicker = F.attempts.length
      ? `Course-end · attempt ${F.attempts.length + 1} of ${finalBudget(S)}`
      : 'All units cleared';
    title = F.attempts.length
      ? 'Retake the course-end assessment'
      : 'The course-end assessment is open';
    sub = `${N * 2} questions from across all ${N} units. ${SL_RULES.pass}% completes the course.`;
    label = F.attempts.length ? 'Retake' : 'Start course-end assessment';
    act = () => p.goFinal();
  } else if (nx.kind === 'finalreview') {
    const pend = finalPending(S);
    accent = WARN;
    strip = false;
    kicker = 'Course-end · review first';
    title = `Review ${pend.length} topic${pend.length > 1 ? 's' : ''}, then retake`;
    sub = `Your last course-end attempt was ${F.attempts[F.attempts.length - 1]?.pct ?? 0}%. The retake opens once you’ve gone back over what you missed.`;
    label = 'See the topics';
    act = () => p.goFinal();
  } else if (nx.kind === 'finalstuck') {
    accent = DANG;
    strip = false;
    kicker = `Course-end · ${F.attempts.length} attempts`;
    title = 'The course-end assessment needs a different approach';
    sub = 'See what to try, or ask your facilitator to review.';
    label = 'See what to try next';
    act = () => p.goFinal();
  } else if (nx.kind === 'complete') {
    accent = SAFE;
    strip = false;
    kicker = 'Course complete';
    title = `You’ve completed ${cu.name}`;
    sub = `All ${N} units cleared and the course-end assessment passed at ${Math.max(...F.attempts.map((a) => a.pct))}%.`;
    label = 'See your result';
    act = () => p.goFinal(`result:${F.attempts.length - 1}`);
  }

  const assessState: SLIconState =
    u.next === 'stuck'
      ? 'stuck'
      : u.next === 'retest' || u.next === 'remediation' || u.next === 'reassess'
        ? 'warn'
        : nx.kind === 'assess'
          ? 'current'
          : 'todo';
  const lastAtt = u.attempts[u.attempts.length - 1];
  const steps: { label: string; state: SLIconState }[] = [
    {
      label: `Learn ${learned}/${items.length}`,
      state: learned === items.length ? 'done' : nx.kind === 'learn' ? 'current' : 'todo',
    },
    {
      label: 'Practice',
      state: u.practiced ? 'done' : nx.kind === 'practice' ? 'current' : 'todo',
    },
    { label: lastAtt ? `Test · ${lastAtt.pct}%` : 'Test', state: assessState },
  ];
  const tinted = accent !== tone;

  return (
    <View
      accessibilityLabel="Up next"
      style={[
        styles.heroCard,
        {
          backgroundColor: tinted ? accent.soft : T.surface,
          borderColor: tinted ? `${accent.solid}55` : `${tone.solid}33`,
        },
      ]}
    >
      <Text style={mk(accent.ink)}>{kicker}</Text>
      <Text style={[mTitle(20), styles.heroTitle]}>{title}</Text>
      <Text style={mBody(12)}>{sub}</Text>
      {strip ? (
        <View style={styles.strip}>
          {steps.map((s, k) => (
            <Fragment key={s.label}>
              {k > 0 ? <View style={styles.stripLine} /> : null}
              <View style={styles.stripStep}>
                <SLStepIcon state={s.state} tone={tone} size={14} />
                <Text
                  style={[
                    styles.stripText,
                    {
                      fontFamily: s.state === 'current' ? FONTS.sansBold : FONTS.sansMedium,
                      color: s.state === 'todo' ? T.muted : T.ink,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {s.label}
                </Text>
              </View>
            </Fragment>
          ))}
        </View>
      ) : null}
      <SLButton
        label={label}
        color={accent.solid}
        onPress={act}
        h={44}
        fs={14}
        arrow
        style={styles.heroCta}
      />
    </View>
  );
};

// ───── Unit node on the timeline ─────

const UnitNode = ({
  cuu,
  u,
  i,
  state: S,
  tone,
  goUnit,
}: PathViewProps & { cuu: SLUnit; u: SLUnitState; i: number }): JSX.Element => {
  const m = unitMeta(u, S.policy);
  const [learned, total] = unitLearned(cuu, u);
  const locked = u.status === 'locked';
  const active = u.status === 'active';
  const carried = u.status === 'carried';
  const state: SLIconState = locked
    ? 'locked'
    : u.status === 'cleared'
      ? 'done'
      : m.k === 'stuck' || m.k === 'blocked' || carried
        ? 'stuck'
        : m.k === 'active'
          ? 'current'
          : 'warn';
  let line: string | null = null;
  if (active) {
    const st = defaultStep(cuu, u);
    const rem = u.remediation?.steps ?? [];
    line = st.startsWith('learn:')
      ? `Learning · ${learned} of ${total} done`
      : st === 'practice'
        ? 'Next: practice set'
        : st === 'assess'
          ? 'Next: unit assessment'
          : st === 'retest'
            ? `Next: retest on ${u.weak.join(', ')}`
            : st.startsWith('remed:')
              ? `Catch-up · ${rem.filter((s) => s.done).length} of ${rem.length} steps`
              : st === 'reassess'
                ? 'Next: reassessment'
                : st === 'stuck'
                  ? `${u.attempts.length} attempts without clearing`
                  : null;
  }
  const sub = locked
    ? `Opens when Unit ${i} is cleared`
    : carried
      ? `${slJoin(u.weak)} on your review list`
      : (line ?? cuu.topics.map((t) => t.name).join(' · '));

  return (
    <View style={styles.nodeRow}>
      <View style={styles.rail}>
        <View style={styles.railIcon}>
          {state === 'current' ? (
            <View style={styles.currentWrap}>
              <View style={[styles.currentHalo, { backgroundColor: tone.soft }]} />
              <View style={[styles.currentDot, { backgroundColor: tone.solid }]}>
                <Text style={[styles.currentNo, { color: inkOn(tone.solid) }]}>{cuu.no}</Text>
              </View>
            </View>
          ) : (
            <SLStepIcon state={state} tone={tone} size={26} />
          )}
        </View>
        <View
          style={[
            styles.railLine,
            u.status === 'cleared' ? { backgroundColor: ST.success, opacity: 0.5 } : null,
          ]}
        />
      </View>
      <Touchable
        accessibilityLabel={`Unit ${cuu.no} · ${cuu.name}`}
        onPress={() => goUnit(i)}
        style={[
          styles.node,
          {
            backgroundColor: active ? m.bg : T.surface,
            borderWidth: active ? 1.5 : 1,
            borderStyle: carried ? 'dashed' : 'solid',
            borderColor: active ? `${m.bd}66` : carried ? `${ST.danger}88` : T.line,
            marginBottom: 9,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={mk(locked ? T.mutedSoft : m.fg)}>
            Unit {cuu.no} · {m.label}
          </Text>
          <Text style={[styles.nodeName, { color: locked ? T.muted : T.ink }]}>{cuu.name}</Text>
          {/* Clamped: real units list ~18 syllabus entries (the prototype's had 2–3). */}
          <Text style={styles.nodeLine} numberOfLines={2}>
            {sub}
          </Text>
          {active && state === 'current' ? (
            <View style={{ marginTop: 8 }}>
              <Bar
                value={total ? (learned / total) * 100 : 0}
                color={tone.solid}
                height={5}
                track={T.surface}
              />
            </View>
          ) : null}
          {u.attempts.length > 0 && !active ? (
            <View style={styles.chips}>
              {u.attempts.map((a, k) => (
                <PctChip key={k} pct={a.pct} />
              ))}
            </View>
          ) : null}
        </View>
        <Icon.chevronRight size={16} color={T.mutedSoft} />
      </Touchable>
    </View>
  );
};

// ───── Course-end node ─────

const CourseEndNode = ({ course: cu, state: S, tone, goFinal }: PathViewProps): JSX.Element => {
  const N = cu.units.length;
  const all = allCleared(S);
  const F = S.final;
  const carried = S.units.filter((u) => u.status === 'carried').length;
  const last = F.attempts[F.attempts.length - 1];
  const pend = finalPending(S).length;
  let label = 'Locked';
  let col: string = T.mutedSoft;
  let state: 'locked' | 'done' | 'stuck' | 'warn' | 'current' = 'locked';
  let line = carried
    ? `Opens once every unit is cleared · ${carried} moved on from`
    : `Opens when all ${N} units are cleared`;
  if (all) {
    if (F.passed) {
      label = `Passed · ${Math.max(...F.attempts.map((a) => a.pct))}%`;
      col = ST.success;
      state = 'done';
      line = 'Course complete';
    } else if (last && last.decision === 'stuck' && finalLeft(S) <= 0) {
      label = `Stuck · ${F.attempts.length} attempts`;
      col = ST.danger;
      state = 'stuck';
      line = 'See what to try, or ask for a review';
    } else if (last && pend) {
      label = `Review ${pend} topic${pend > 1 ? 's' : ''} first`;
      col = ST.warning;
      state = 'warn';
      line = `Last attempt ${last.pct}%`;
    } else {
      label = last ? 'Retake open' : 'Open';
      col = tone.ink;
      state = 'current';
      line = `${N * 2} questions · ${SL_RULES.pass}% completes the course`;
    }
  }
  const boxBg =
    state === 'done'
      ? ST.success
      : state === 'locked'
        ? T.chip
        : state === 'current'
          ? tone.solid
          : state === 'warn'
            ? ST.warningSoft
            : ST.dangerSoft;
  const trophy =
    state === 'done' || state === 'current'
      ? '#fff'
      : state === 'locked'
        ? T.muted
        : state === 'warn'
          ? ST.warning
          : ST.danger;

  return (
    <View style={styles.nodeRow}>
      <View style={[styles.rail, { paddingTop: 14 }]}>
        <View style={[styles.endBox, { backgroundColor: boxBg }]}>
          <Icon.trophy size={14} color={trophy} />
        </View>
      </View>
      <Touchable
        accessibilityLabel="Whole-course check"
        onPress={() => goFinal()}
        style={[
          styles.node,
          {
            backgroundColor: T.surface,
            borderWidth: 1,
            borderStyle: all ? 'solid' : 'dashed',
            borderColor: state === 'current' ? `${tone.solid}55` : T.line,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={mk(col)}>Course-end · {label}</Text>
          <Text style={[styles.nodeName, { color: all ? T.ink : T.muted }]}>
            Whole-course check
          </Text>
          <Text style={styles.nodeLine}>{line}</Text>
        </View>
        <Icon.chevronRight size={16} color={T.mutedSoft} />
      </Touchable>
    </View>
  );
};

const styles = StyleSheet.create({
  // hero (prototype pathView header: padding 12/14/14, gap 11)
  hero: { paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  heroBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroKickRow: { flexDirection: 'row', alignItems: 'center', gap: 5, opacity: 0.9 },
  heroKick: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#fff',
    flexShrink: 1,
  },
  heroName: {
    fontSize: 18,
    fontFamily: FONTS.sansBold,
    color: '#fff',
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  ringText: { fontSize: 11.5, fontFamily: FONTS.monoBold, color: '#fff' },
  // up-next card (border 1, r14, padding 14/15/15)
  heroCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingTop: 14,
    paddingHorizontal: 15,
    paddingBottom: 15,
  },
  heroTitle: { marginTop: 4, marginBottom: 5 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  stripLine: { flexGrow: 0, flexShrink: 1, flexBasis: 14, height: 1.5, backgroundColor: T.line },
  stripStep: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  stripText: { fontSize: 11, flexShrink: 1 },
  heroCta: { width: '100%', marginTop: 13 },
  // review list (card padding 12/15/6)
  reviewCard: { paddingTop: 12, paddingBottom: 6 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  reviewIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h13: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  reviewCount: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  reviewTopic: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  reviewWhy: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft, marginTop: 1 },
  reviewGo: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  // path heading (margin 4/0/2, baseline, gap 8)
  pathHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4, marginBottom: 2 },
  pathSub: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  // timeline
  nodeRow: { flexDirection: 'row', gap: 11 },
  rail: { width: 26, alignItems: 'center' },
  railIcon: { paddingTop: 14 },
  railLine: { flex: 1, width: 2, minHeight: 10, marginTop: 4, backgroundColor: T.line },
  currentWrap: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  // box-shadow: 0 0 0 4px tone.soft → a 34px halo behind the 26px dot, outside layout.
  currentHalo: { position: 'absolute', width: 34, height: 34, borderRadius: 17 },
  currentDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentNo: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  node: {
    flex: 1,
    minWidth: 0,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nodeName: { fontSize: 13.5, fontFamily: FONTS.sansBold, marginTop: 2, lineHeight: 17 },
  nodeLine: {
    fontSize: 11,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    marginTop: 2,
    lineHeight: 15,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 7 },
  endBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // facilitator card
  helpCard: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  helpTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  helpBody: { fontSize: 11, fontFamily: FONTS.sans, color: T.muted, lineHeight: 15, marginTop: 1 },
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  askText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  // __DEV__ prototype-controls pill
  demoPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.mutedSoft,
  },
  demoText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.muted },
});
