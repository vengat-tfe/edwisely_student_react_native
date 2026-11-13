// Self-learning PATH — the landing view: plum hero, the "Up next" card, the review list,
// the module timeline and the course-end node. Prototype layout (pathView / heroCard /
// unitNode / courseEndNode), driven by the backend's LearningPath (handoff §6, copy §19).
import { Fragment, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import {
  COURSE_END_LABEL,
  courseEndPart,
  deUnit,
  facOf,
  flowNext,
  isStuckish,
  learnBlocks,
  learnDone,
  moduleLabel,
  partTitle,
  pctRound,
  questionsLabel,
  roleOf,
  rulesOf,
  slJoin,
  statusOf,
  triesUsed,
  unitMeta,
  unitParts,
  unitRulesOf,
} from '../selflearn/flow';
import type { SLPart, SLPath, SLReviewItem } from '../selflearn/types';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';
import { Bar, GradientBg, Ring } from './atoms';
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

export interface PathViewProps {
  path: SLPath;
  courseName: string;
  tone: Tone;
  code?: string | null;
  insets: EdgeInsets;
  onExit: () => void;
  /** Open a module's page. */
  goPart: (partId: number) => void;
  /** Open a module on a given step (null = its default step). */
  openStep: (partId: number, blockId: number | null) => void;
  goFinal: () => void;
  openReview: (item: SLReviewItem) => void;
  markReviewed: (item: SLReviewItem) => void;
  onRules: () => void;
}

export const PathView = (p: PathViewProps): JSX.Element => {
  const { path, tone, insets } = p;
  const units = unitParts(path);
  const N = units.length;
  const [hero, setHero] = useState({ w: 0, h: 0 });
  const cleared = path.flow?.units_cleared ?? units.filter((u) => statusOf(u) === 'cleared').length;
  const review = (path.flow?.review_list ?? []).filter((r) => !r.done);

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
            accessibilityLabel="Exit self-learning"
            onPress={p.onExit}
            style={styles.heroBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.heroKickRow}>
              <Icon.route size={11} color="#fff" />
              <Text style={styles.heroKick} numberOfLines={1}>
                Self-learning mode{p.code ? ` · ${p.code}` : ''}
              </Text>
            </View>
            <Text style={styles.heroName} numberOfLines={1}>
              {p.courseName}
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

        {review.length > 0 ? (
          <View style={[slStyles.card, styles.reviewCard]}>
            <View style={styles.reviewHead}>
              <View style={styles.reviewIcon}>
                <Icon.flag size={13} color={ST.warning} />
              </View>
              <Text style={styles.h13}>Review list</Text>
              <Text style={styles.reviewCount}>· {review.length}</Text>
            </View>
            {review.map((r) => (
              <Touchable
                key={`${r.part_id}|${r.topic_id}`}
                accessibilityLabel={`Review ${r.name}`}
                onPress={() => (r.deck_block_id ? p.openReview(r) : p.markReviewed(r))}
                style={styles.reviewRow}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.reviewTopic}>{r.name}</Text>
                  <Text style={styles.reviewWhy}>
                    Module {r.unit_no} · {deUnit(r.why)}
                  </Text>
                </View>
                <Text style={[styles.reviewGo, { color: tone.ink }]}>
                  {r.deck_block_id ? 'Review →' : 'Mark reviewed'}
                </Text>
              </Touchable>
            ))}
          </View>
        ) : null}

        <View>
          <View style={styles.pathHead}>
            <Text style={styles.h13}>Your path</Text>
            <Text style={styles.pathSub}>
              · {N} module{N === 1 ? '' : 's'}, in order
            </Text>
          </View>
          {units.map((part, i) => (
            <UnitNode key={part.id} part={part} prev={units[i - 1]} {...p} />
          ))}
          {courseEndPart(path) ? <CourseEndNode {...p} /> : null}
        </View>
      </ScrollView>
    </>
  );
};

// ───── "Up next" hero card (§6.1, copy §19 "Hero by kind") ─────

const HeroCard = (p: PathViewProps): JSX.Element => {
  const { path, tone } = p;
  const rules = rulesOf(path);
  const fac = facOf(rules);
  const units = unitParts(path);
  const N = units.length;
  const nx = flowNext(path);
  const part = nx.part;
  const ce = path.flow?.course_end ?? null;
  const ur = part
    ? unitRulesOf(path, part)
    : { pass: rules.pass_pct, floor: rules.retest_floor, budget: rules.unit_budget };
  const idx = part ? units.findIndex((u) => u.id === part.id) : -1;
  const nextUnit = idx >= 0 ? units[idx + 1] : undefined;
  const nextLabel = nextUnit
    ? `Module ${nextUnit.unit_no}`
    : ce
      ? 'the course-end assessment'
      : 'the end of the course';
  const [learned, nLearn] = part ? learnDone(part) : [0, 0];
  const weak = (part?.flow?.weak_topics ?? []).map((t) => t.name);
  const attNo = part ? triesUsed(part) + 1 : 1;
  const modNo = part?.unit_no ?? 1;
  const where = part ? moduleLabel(part) : '';

  let kicker = `Up next · ${where}`;
  let title = nx.block?.title ?? (part ? partTitle(part) || `Module ${part.unit_no}` : '');
  let sub = '';
  let label = 'Continue';
  let act = (): void => {
    if (part) p.openStep(part.id, nx.block?.id ?? null);
  };
  let accent = tone;
  let strip = true;

  switch (nx.kind) {
    case 'learn': {
      const b = nx.block;
      const what =
        b?.block_type === 'concept_deck' && b.content?.card_count
          ? `Study deck · ${b.content.card_count} cards`
          : 'Learning item';
      sub = `${what}. ${learned} of ${nLearn} learning items done in this module.`;
      label = learned ? 'Continue learning' : 'Start the module';
      break;
    }
    case 'practice':
      title = 'Practice set';
      sub = `${nx.block?.assessment?.question_count ? `${nx.block.assessment.question_count} questions` : 'Questions'} with instant feedback. Not marked, and it doesn’t use an attempt.`;
      label = 'Start practice';
      break;
    case 'assess':
      title = `Module ${modNo} assessment`;
      sub = `${nx.block ? `${questionsLabel(nx.block)} questions. ` : ''}${ur.pass}% clears the module and opens ${nextLabel}.`;
      label = 'Take the assessment';
      break;
    case 'retest':
      accent = WARN;
      kicker = `Retest · ${where}`;
      title = `Focused retest on ${slJoin(weak) || 'the topics you missed'}`;
      sub = `New questions on what you missed. Attempt ${attNo} of ${ur.budget}.`;
      label = 'Start retest';
      break;
    case 'catchup': {
      const steps = part?.blocks.filter((b) => roleOf(b) === 'catchup') ?? [];
      const k = nx.block ? steps.findIndex((b) => b.id === nx.block?.id) : -1;
      accent = WARN;
      kicker = `Catch-up · Module ${modNo}${k >= 0 ? ` · step ${k + 1} of ${steps.length}` : ''}`;
      sub = 'Built from the topics you missed. A reassessment with new questions follows.';
      label = 'Continue catch-up';
      break;
    }
    case 'evaluating': {
      const failed = !!part?.flow?.evaluation?.failed;
      accent = WARN;
      strip = false;
      kicker = `Being evaluated · ${where}`;
      title = 'Your submission is being evaluated';
      sub = failed
        ? 'This is taking longer than expected. Please be patient; your submission is saved and your result will show here.'
        : 'Your result and the next step will show here in a moment.';
      label = 'View status';
      break;
    }
    case 'reassess':
      accent = WARN;
      kicker = `Up next · ${where}`;
      title = `Module ${modNo} reassessment`;
      sub = `New questions across the module. Attempt ${attNo} of ${ur.budget}.`;
      label = 'Start reassessment';
      break;
    case 'stuck': {
      const used = part?.flow?.attempts_used ?? 0;
      accent = DANG;
      strip = false;
      kicker = `${rules.policy === 'block' ? 'Blocked' : 'Stuck'} · ${where}`;
      title = `Module ${modNo} needs a different approach`;
      sub =
        rules.policy === 'block'
          ? `${used} attempts without clearing. ${nextLabel.charAt(0).toUpperCase()}${nextLabel.slice(1)} stays closed until this module is cleared or ${fac} reviews it.`
          : `${used} attempts without clearing. You can move on to the next module.`;
      label = 'View';
      act = () => part && p.openStep(part.id, null);
      break;
    }
    case 'carried': {
      const others = units.filter((u) => u.id !== part?.id).every((u) => statusOf(u) === 'cleared');
      accent = DANG;
      strip = false;
      kicker = `Moved on · ${where}`;
      title = `Module ${modNo} is still not cleared`;
      sub = others
        ? 'Every other module is done. The course-end assessment opens once this one is cleared.'
        : 'This one stays on your path as not cleared.';
      label = nx.block ? 'Take the reassessment' : 'View module';
      act = () => part && (nx.block ? p.openStep(part.id, nx.block.id) : p.goPart(part.id));
      break;
    }
    case 'final': {
      const tried = (ce?.attempts_used ?? 0) > 0;
      accent = SAFE;
      strip = false;
      kicker = tried
        ? `Course-end assessment · attempt ${(ce?.attempts_used ?? 0) + 1} of ${ce?.budget ?? rules.course_end_budget}`
        : 'All modules cleared';
      title = tried ? 'Retake the course-end assessment' : 'The course-end assessment is open';
      sub = `Questions from across all ${N} modules. ${rules.pass_pct}% completes the course.`;
      label = tried ? 'Retake' : 'Start course-end assessment';
      act = p.goFinal;
      break;
    }
    case 'finalreview': {
      const pend = (ce?.flagged_topics ?? []).filter((f) => !f.done).length;
      accent = WARN;
      strip = false;
      kicker = 'Course-end assessment · review first';
      title = `Review ${pend} topic${pend === 1 ? '' : 's'}, then retake`;
      sub = `Your last course-end attempt was ${pctRound(ce?.attempts?.[ce.attempts.length - 1]?.pct ?? ce?.best_pct)}%. The retake opens once you’ve gone back over what you missed.`;
      label = 'See the topics';
      act = p.goFinal;
      break;
    }
    case 'finalstuck':
      accent = DANG;
      strip = false;
      kicker = `Course-end assessment · ${ce?.attempts_used ?? 0} attempts`;
      title = 'The course-end assessment needs a different approach';
      sub = `You can ask ${fac} to review.`;
      label = 'View';
      act = p.goFinal;
      break;
    case 'complete':
      accent = SAFE;
      strip = false;
      kicker = 'Course complete';
      if (ce) {
        title = `You’ve completed ${p.courseName}`;
        sub = `All ${N} modules cleared and the course-end assessment passed at ${pctRound(ce.best_pct)}%.`;
        label = 'See your result';
        act = p.goFinal;
      } else {
        title = `You’ve cleared all ${N} modules`;
        sub = 'Everything in your path stays open, so you can go back and revise any module.';
        label = 'Review Module 1';
        act = () => units[0] && p.goPart(units[0].id);
      }
      break;
    default:
      break;
  }

  // Strip: Learn k/n · Practice · Assessment (last %)
  const s = part ? statusOf(part) : 'not_started';
  const practice = part?.blocks.filter((b) => roleOf(b) === 'practice') ?? [];
  const lastAtt = part?.flow?.attempts[part.flow.attempts.length - 1];
  const assessState: SLIconState = isStuckish(s)
    ? 'stuck'
    : ['retest_due', 'catchup', 'reassess_due', 'evaluating'].includes(s)
      ? 'warn'
      : nx.kind === 'assess'
        ? 'current'
        : 'todo';
  const steps: { label: string; state: SLIconState }[] = [
    {
      label: `Learn ${learned}/${nLearn}`,
      state: nLearn && learned === nLearn ? 'done' : nx.kind === 'learn' ? 'current' : 'todo',
    },
    ...(practice.length
      ? [
          {
            label: 'Practice',
            state: (practice.every((b) => b.progress.completed)
              ? 'done'
              : nx.kind === 'practice'
                ? 'current'
                : 'todo') as SLIconState,
          },
        ]
      : []),
    {
      label: lastAtt ? `Assessment · ${pctRound(lastAtt.pct)}%` : 'Assessment',
      state: assessState,
    },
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
          {steps.map((st, k) => (
            <Fragment key={st.label}>
              {k > 0 ? <View style={styles.stripLine} /> : null}
              <View style={styles.stripStep}>
                <SLStepIcon state={st.state} tone={tone} size={14} />
                <Text
                  style={[
                    styles.stripText,
                    {
                      fontFamily: st.state === 'current' ? FONTS.sansBold : FONTS.sansMedium,
                      color: st.state === 'todo' ? T.muted : T.ink,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {st.label}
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

// ───── Module node on the timeline ─────

const UnitNode = ({
  part,
  prev,
  path,
  tone,
  goPart,
}: PathViewProps & { part: SLPart; prev: SLPart | undefined }): JSX.Element => {
  const rules = rulesOf(path);
  const ur = unitRulesOf(path, part);
  const m = unitMeta(part, rules);
  const s = statusOf(part);
  const [learned, total] = learnDone(part);
  const locked = s === 'locked';
  const carried = s === 'carried';
  const active = !locked && !carried && s !== 'cleared';
  const state: SLIconState = locked
    ? 'locked'
    : s === 'cleared'
      ? 'done'
      : isStuckish(s) || carried
        ? 'stuck'
        : m.k === 'active'
          ? 'current'
          : 'warn';
  const atts = part.flow?.attempts ?? [];
  const weak = (part.flow?.weak_topics ?? []).map((t) => t.name);
  let line: string | null = null;
  if (active) {
    if (s === 'retest_due') line = `Retest due on ${slJoin(weak) || 'the topics you missed'}`;
    else if (s === 'catchup') {
      const c = part.blocks.filter((b) => roleOf(b) === 'catchup');
      line = `Catch-up · ${c.filter((b) => b.progress.completed).length} of ${c.length} steps, then a reassessment`;
    } else if (s === 'reassess_due')
      line = `Reassessment due · attempt ${triesUsed(part) + 1} of ${ur.budget}`;
    else if (s === 'evaluating')
      line = part.flow?.evaluation?.failed
        ? 'Submitted · being evaluated, taking longer than expected'
        : 'Submitted · being evaluated';
    else if (isStuckish(s))
      line = `${atts.length} attempts without clearing (${atts.map((a) => `${pctRound(a.pct)}%`).join(' → ')})`;
    else line = `Learning · ${learned} of ${total} done`;
  }
  const sub = locked
    ? `Opens when ${prev ? moduleLabel(prev) : `Module ${part.unit_no - 1}`} is cleared${rules.policy === 'advance' ? `, or when you move on from it after ${ur.budget} attempts` : ''}.`
    : carried
      ? `You moved on after ${atts.length} attempts.${weak.length ? ` ${slJoin(weak)} ${weak.length > 1 ? 'are' : 'is'} on your review list.` : ''}`
      : (line ??
        learnBlocks(part)
          .map((b) => b.title)
          .join(' · '));

  return (
    <View style={styles.nodeRow}>
      <View style={styles.rail}>
        <View style={styles.railIcon}>
          {state === 'current' ? (
            <View style={styles.currentWrap}>
              <View style={[styles.currentHalo, { backgroundColor: tone.soft }]} />
              <View style={[styles.currentDot, { backgroundColor: tone.solid }]}>
                <Text style={[styles.currentNo, { color: inkOn(tone.solid) }]}>{part.unit_no}</Text>
              </View>
            </View>
          ) : (
            <SLStepIcon state={state} tone={tone} size={26} />
          )}
        </View>
        <View
          style={[
            styles.railLine,
            s === 'cleared' ? { backgroundColor: ST.success, opacity: 0.5 } : null,
          ]}
        />
      </View>
      <Touchable
        accessibilityLabel={moduleLabel(part)}
        onPress={() => goPart(part.id)}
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
            Module {part.unit_no} · {m.label}
            {part.progress.time_spent_sec >= 60
              ? ` · ${Math.round(part.progress.time_spent_sec / 60)}m`
              : ''}
          </Text>
          {/* "Module 1 · In progress" above already names it — skip a title that only repeats it. */}
          {partTitle(part) ? (
            <Text style={[styles.nodeName, { color: locked ? T.muted : T.ink }]}>
              {partTitle(part)}
            </Text>
          ) : null}
          <Text style={styles.nodeLine} numberOfLines={3}>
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
          {atts.length > 0 && !active ? (
            <View style={styles.chips}>
              {atts.map((a) => (
                <PctChip key={a.attempt_id} pct={a.pct} pass={ur.pass} floor={ur.floor} />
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

const CourseEndNode = ({ path, tone, goFinal }: PathViewProps): JSX.Element => {
  const units = unitParts(path);
  const N = units.length;
  const rules = rulesOf(path);
  const ce = path.flow?.course_end;
  const status = ce?.status ?? 'locked';
  const carried = path.flow?.units_carried ?? 0;
  const flagged = (ce?.flagged_topics ?? []).filter((f) => !f.done).length;
  let label = COURSE_END_LABEL[status] ?? 'Locked';
  let col: string = T.mutedSoft;
  let state: 'locked' | 'done' | 'stuck' | 'warn' | 'current' = 'locked';
  let line = carried
    ? `Opens once every module is cleared · ${carried} moved on from`
    : `Opens when all ${N} modules are cleared`;
  if (status === 'passed') {
    label = `Passed · ${pctRound(ce?.best_pct)}%`;
    col = ST.success;
    state = 'done';
    line = 'Course complete';
  } else if (status === 'stuck' || status === 'review_requested') {
    label = `${COURSE_END_LABEL[status]} · ${ce?.attempts_used ?? 0} attempts`;
    col = ST.danger;
    state = 'stuck';
    line = `Ask ${facOf(rules)} to review`;
  } else if (status === 'review') {
    label = `Review ${flagged} topic${flagged === 1 ? '' : 's'} first`;
    col = ST.warning;
    state = 'warn';
    line = `Best attempt ${pctRound(ce?.best_pct)}%`;
  } else if (status === 'open' || status === 'retake') {
    col = tone.ink;
    state = 'current';
    line = `${rules.pass_pct}% completes the course`;
  }
  const open = status !== 'locked';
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
        accessibilityLabel="Course-end assessment"
        onPress={goFinal}
        style={[
          styles.node,
          {
            backgroundColor: T.surface,
            borderWidth: 1,
            borderStyle: open ? 'solid' : 'dashed',
            borderColor: state === 'current' ? `${tone.solid}55` : T.line,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={mk(col)}>Course-end · {label}</Text>
          <Text style={[styles.nodeName, { color: open ? T.ink : T.muted }]}>
            Course-end assessment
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
});
