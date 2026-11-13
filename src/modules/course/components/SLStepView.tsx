// Self-learning STEP pages inside a module (handoff §7 "what the right pane shows", §9, §13, §15):
//   block (assessment) → the intro (facts, notes, what happens after, rules and proctoring)
//                         or "Not open right now" / "Evaluation in progress" / locked
//   result             → one attempt's result (decision head, topic bars, trend, answers),
//                         polling while it's being evaluated
//   stuck              → progress across tries + the college's rule (move on / ask for review)
//   cleared            → the cleared summary
// Exported pieces (AssessmentIntro, ResultPane) are reused by the course-end view.
import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { showAlert } from '@core/utils';

import { Icon } from '../Icons';
import { selfLearnKeys, useSLResult } from '../hooks/useSelfLearn';
import {
  beforeYouStart,
  blocksByRole,
  catchupRoundForAttempt,
  catchupStepOf,
  facOf,
  findBlock,
  fmtDur,
  isDue,
  isGraded,
  isPlayable,
  isWebOnly,
  WEB_ONLY_VIDEO_MSG,
  isStuckish,
  howGraded,
  kindLabel,
  learnDone,
  moduleLabel,
  partTitle,
  pctCol,
  pctRound,
  policyLine,
  progressLine,
  questionsLabel,
  ROLE_LABEL,
  roleOf,
  rulesOf,
  slJoin,
  statusOf,
  topicPct,
  topicRows,
  fmtMarks,
  resultTotalSec,
  topicsHeadline,
  triesUsed,
  unitParts,
  unitRulesOf,
  isAre,
  courseEndPart,
} from '../selflearn/flow';
import type { SLBlock, SLPart, SLPath, SLResult } from '../selflearn/types';
import { selfLearnApi } from '../services/selfLearnApi';
import { FONTS, ST, T, type Tone } from '../theme';
import { mBody, mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import {
  SLIntegrity,
  SLNextSteps,
  SLObjectiveResult,
  SLSinceLast,
  SLTypeResult,
} from './SLResultSections';
import {
  B,
  FullBtn,
  RuleBody,
  RuleTitle,
  SLBars,
  SLIntroCard,
  SLNote,
  SLOutcomes,
  SLPendingBox,
  SLResultHead,
  SLRuleCard,
  SLTrend,
} from './SLStepParts';
import { SLFooter, SLTopBar, unitCta, type SLStepRef, type UnitNavProps } from './SLUnitView';

export const WARN: Tone = { solid: ST.warning, ink: ST.warning, soft: ST.warningSoft };

export interface StepActions {
  startAttempt: (partId: number, blockId: number) => void;
  moveOn: (partId: number) => void;
  requestReview: (partId: number) => void;
  /** Re-read the path (the result became released, "Check again"). */
  refresh: () => void;
  /** Open a study deck from a result; closing it comes back to that result (ISS_058). */
  openDeck: (blockId: number) => void;
}

const Stack = ({ children }: { children: ReactNode }): JSX.Element => (
  <ScrollView
    style={{ flex: 1 }}
    contentContainerStyle={slStyles.stack}
    showsVerticalScrollIndicator={false}
  >
    {children}
  </ScrollView>
);

const Cta = ({
  label,
  color,
  onPress,
  disabled,
}: {
  label: string;
  color: string;
  onPress: () => void;
  disabled?: boolean;
}): JSX.Element => (
  <SLButton
    label={label}
    color={color}
    onPress={onPress}
    disabled={disabled}
    arrow
    style={{ flex: 1 }}
  />
);

interface PageProps {
  kicker: string;
  title: string;
  kc?: string | null;
  onBack: () => void;
  insets: EdgeInsets;
  body: ReactNode;
  foot: ReactNode;
}
export const SLPage = ({
  kicker,
  title,
  kc,
  onBack,
  insets,
  body,
  foot,
}: PageProps): JSX.Element => (
  <>
    <SLTopBar
      kicker={kicker}
      title={title}
      onBack={onBack}
      kickColor={kc ?? T.mutedSoft}
      topInset={insets.top}
    />
    <Stack>{body}</Stack>
    {foot ? <SLFooter bottomInset={insets.bottom}>{foot}</SLFooter> : null}
  </>
);

// ═════════════════════════ Assessment intro (§9) ═════════════════════════

interface IntroProps {
  path: SLPath;
  part: SLPart;
  block: SLBlock;
  tone: Tone;
  insets: EdgeInsets;
  onBack: () => void;
  actions: StepActions;
  /** Open another step of the same module. */
  openStep: (step: SLStepRef) => void;
  goCurrent: () => void;
  goPart: (partId: number) => void;
  goPath: () => void;
  goFinal: () => void;
  /** Open a step of any module (the screen's openStep). */
  navOpen: (partId: number, step: SLStepRef | null) => void;
  /** Course-end: the part is the course-end part. */
  courseEnd?: boolean;
}

export const AssessmentIntro = (p: IntroProps): JSX.Element => {
  const { path, part, block: b, tone, insets, actions: A } = p;
  const rules = rulesOf(path);
  const fac = facOf(rules);
  const role = roleOf(b);
  const graded = isGraded(b);
  const ce = p.courseEnd ? path.flow?.course_end : null;
  const ur = p.courseEnd
    ? {
        pass: rules.pass_pct,
        floor: rules.retest_floor,
        budget: ce?.budget ?? rules.course_end_budget,
      }
    : unitRulesOf(path, part);
  const used = p.courseEnd ? (ce?.attempts_used ?? 0) : triesUsed(part);
  const attNo = Math.min(used + 1, ur.budget);
  const units = unitParts(path);
  const idx = units.findIndex((u) => u.id === part.id);
  const nextU = units[idx + 1];
  const s = statusOf(part);
  const open = b.progress.open_attempt_id != null;
  const a = b.assessment;
  const pr = a?.proctoring;
  const timed = !!a?.time_limit_sec;
  const lastReleased = [...b.progress.attempts].reverse().find((x) => x.released);
  const lastResult = lastReleased
    ? () => p.openStep({ kind: 'result', attemptId: lastReleased.attempt_id })
    : null;
  const playable = isPlayable(b);
  const webOnly = isWebOnly(b);
  const weak = (part.flow?.weak_topics ?? []).map((t) => t.name);
  // Fall back to the weak topics so the focus line is never missing (ISS_046).
  const catchupTopics = (
    b.catchup_practice?.topics ??
    part.flow?.catchup_topics ??
    part.flow?.weak_topics ??
    []
  ).map((t) => t.name);
  const lastTry = (part.flow?.attempts ?? []).slice(-1)[0];
  const step = role === 'catchup' ? catchupStepOf(part, b.id) : null;

  // Locked block
  if (b.state === 'locked')
    return (
      <SLPage
        kicker={`${kindLabel(b)} · locked`}
        title={moduleLabel(part)}
        onBack={p.onBack}
        insets={insets}
        body={
          <View style={slStyles.card}>
            <SLStepIcon state="locked" tone={tone} size={40} />
            <Text style={[mTitle(18), { marginTop: 12, marginBottom: 6 }]}>{b.title}</Text>
            <Text style={mBody()}>
              {b.locked_reason.length ? b.locked_reason.join(' ') : 'This step isn’t open yet.'}
            </Text>
          </View>
        }
        foot={<Cta label="Go to the current step" color={tone.solid} onPress={p.goCurrent} />}
      />
    );

  // Graded: last submission still being evaluated
  const lastSub = b.progress.last_submitted_attempt_id;
  if (graded && !open && lastSub && b.progress.evaluation_failed)
    return (
      <SLPage
        kicker="Being evaluated"
        title={moduleLabel(part)}
        kc={ST.warning}
        onBack={p.onBack}
        insets={insets}
        body={
          <SLRuleCard bg={ST.warningSoft} bd={`${ST.warning}55`}>
            <RuleTitle size={14}>Evaluation in progress</RuleTitle>
            <RuleBody>
              This is taking longer than expected. Your submission is saved and is still being
              evaluated. Please be patient; your result, and the step it opens, will show here as
              soon as it’s ready. You don’t need to submit it again.
            </RuleBody>
          </SLRuleCard>
        }
        foot={<Cta label="Back to the path" color={tone.solid} onPress={p.onBack} />}
      />
    );
  if (graded && !open && lastSub && b.progress.pending_evaluation)
    return <ResultPane {...p} attemptId={lastSub} onBack={p.onBack} goCurrent={p.goCurrent} />;

  // Graded but not due
  if (graded && !p.courseEnd && !isDue(part, b))
    return (
      <SLPage
        kicker={ROLE_LABEL[role] ?? kindLabel(b)}
        title={moduleLabel(part)}
        onBack={p.onBack}
        insets={insets}
        body={
          <View style={slStyles.card}>
            <Text style={mTitle(17)}>
              {s === 'cleared' ? 'This module is already cleared.' : 'Not open right now.'}
            </Text>
          </View>
        }
        foot={
          <>
            {lastResult ? <SLGhost label="Last result" onPress={lastResult} /> : null}
            <Cta label="Go to the current step" color={tone.solid} onPress={p.goCurrent} />
          </>
        }
      />
    );

  // ── Intro ──
  const kc = role === 'assessment' || role === 'course_end' || !graded ? tone : WARN;
  const [learned, nLearn] = learnDone(part);
  const titleTxt = open
    ? 'Pick up where you left off'
    : !graded
      ? b.block_type === 'curiosity'
        ? 'Curiosity'
        : role === 'catchup'
          ? 'Catch-up practice'
          : 'Practice set'
      : role === 'course_end'
        ? used
          ? 'New questions across the whole course'
          : 'Bring the whole course together'
        : role === 'retest'
          ? `A short retest on ${slJoin(weak) || 'the topics you missed'}`
          : role === 'reassessment'
            ? 'New questions across the whole module'
            : 'Show what you’ve learned in this module';

  const facts: [string, string][] = graded
    ? [
        ['Questions', questionsLabel(b)],
        ['Pass mark', `${ur.pass}%`],
        ['Attempt', `${attNo} of ${ur.budget}`],
        p.courseEnd
          ? ['Covers', `All ${units.length} modules`]
          : ['Counts towards', 'Your path only'],
        ...(timed
          ? ([['Time limit', `${Math.round((a?.time_limit_sec ?? 0) / 60)} min`]] as [
              string,
              string,
            ][])
          : []),
      ]
    : [
        ['Questions', questionsLabel(b)],
        ['Marked', 'Not marked'],
        ['Attempts', 'Doesn’t use one'],
      ];

  const lastChance = graded && attNo >= ur.budget;
  const clears = `Module ${part.unit_no} is cleared${nextU ? ` and Module ${nextU.unit_no} opens` : ''}.`;
  const policyCap = policyLine(rules).replace(/^./, (c) => c.toUpperCase());
  let outcomes: [string, string, string][] = [];
  if (p.courseEnd)
    outcomes = [
      [`${ur.pass}%+`, 'The course is complete.', ST.success],
      [
        `<${ur.pass}%`,
        'The topics you missed are flagged. Review them, then retake with new questions.',
        ST.warning,
      ],
      [`${ur.budget} tries`, `No more attempts; you can ask ${fac} to review.`, ST.danger],
    ];
  else if (graded && lastChance)
    outcomes = [
      [`${ur.pass}%+`, clears, ST.success],
      [`<${ur.pass}%`, `${policyCap}.`, ST.danger],
    ];
  else if (role === 'retest')
    outcomes = [
      [`${ur.pass}%+`, clears, ST.success],
      [`<${ur.pass}%`, 'A catch-up on these topics, then a reassessment.', ST.danger],
    ];
  else if (graded)
    outcomes = [
      [`${ur.pass}%+`, clears, ST.success],
      [
        `${ur.floor}–${ur.pass - 1}%`,
        'Another assessment: a short retest on the topics you missed.',
        ST.warning,
      ],
      [`<${ur.floor}%`, 'A catch-up built from your weak topics, then a reassessment.', ST.danger],
    ];

  // Rules and proctoring (§9)
  const rulesList: string[] = [];
  if (pr) {
    // No generic "Proctoring is enabled." line — QA asked for it to go; the concrete rules below
    // say what's checked (ISS_074).
    if (!pr.enabled) rulesList.push('This test isn’t proctored.');
    if (pr.enabled && pr.tab_switch_limit > 0)
      rulesList.push(
        `Leaving the app isn’t allowed${pr.auto_submit ? `; leaving ${pr.tab_switch_limit} time${pr.tab_switch_limit === 1 ? '' : 's'} submits the test automatically` : ''}.`,
      );
    if (pr.enabled && pr.block_copy_paste) rulesList.push('Copy and paste are disabled.');
  }
  const maxOpens = a?.max_opens ?? 0;
  if (maxOpens > 0)
    rulesList.push(
      `You can open this test ${maxOpens === 1 ? 'once' : `${maxOpens} times`}; opening it again submits it.`,
    );
  if (a?.delivery_mode === 'adaptive')
    rulesList.push(
      a.question_count
        ? `Up to ${a.question_count} questions, one at a time. There’s no going back.`
        : 'One question at a time — there’s no fixed number, and no going back.',
    );

  const notOpen = b.window.not_started || b.window.closed;
  const outOfTries = graded && !open && used >= ur.budget;
  const startLabel = open
    ? 'Resume'
    : !graded
      ? 'Start practice'
      : role === 'course_end'
        ? used
          ? 'Start retake'
          : 'Start course-end assessment'
        : role === 'retest'
          ? 'Start retest'
          : role === 'reassessment'
            ? 'Start reassessment'
            : 'Start assessment';
  const practice = blocksByRole(part, 'practice');
  const practiceUndone = role === 'assessment' && practice.find((x) => !x.progress.completed);
  const kicker = p.courseEnd
    ? `Course-end assessment${used ? ` · attempt ${attNo} of ${ur.budget}` : ''}`
    : graded
      ? `${ROLE_LABEL[role] ?? 'Assessment'} · attempt ${attNo} of ${ur.budget}`
      : role === 'catchup'
        ? `Catch-up · practice${step ? ` · step ${step.k} of ${step.n}` : ''}`
        : `${ROLE_LABEL[role] ?? 'Practice'} · not marked`;

  return (
    <SLPage
      kicker={kicker}
      title={p.courseEnd ? 'Course-end assessment' : moduleLabel(part)}
      kc={kc.ink}
      onBack={p.onBack}
      insets={insets}
      body={
        <>
          <SLIntroCard
            icon={p.courseEnd ? Icon.trophy : Icon.target}
            iconTone={kc}
            title={titleTxt}
            facts={facts}
          />
          {webOnly ? (
            <SLNote bg={ST.warningSoft} bd={`${ST.warning}33`}>
              <B>Video assessments can only be taken on the web app.</B> Open this course on the web
              to record and submit your answers — your result shows here once it’s evaluated.
            </SLNote>
          ) : !playable ? (
            <SLNote bg={T.surfaceAlt} bd={T.line}>
              <B>{kindLabel(b)} isn’t available in the app yet.</B> Open this course on the web to
              take it — your progress shows here as soon as you submit.
            </SLNote>
          ) : null}
          {role === 'catchup' && catchupTopics.length ? (
            <SLNote bg={ST.warningSoft} bd={`${ST.warning}33`}>
              Ungraded practice on the topics you scored lowest in: <B>{slJoin(catchupTopics)}</B>.
              You must complete it before the reassessment opens.
            </SLNote>
          ) : null}
          {(role === 'retest' || role === 'reassessment') && lastTry ? (
            <SLNote bg={T.surfaceAlt} bd={T.line}>
              <B>Last time: {pctRound(lastTry.pct)}%.</B>
              {weak.length ? ` Focus on: ${slJoin(weak)}.` : ''}
            </SLNote>
          ) : null}
          {b.progress.pending_evaluation ? (
            <SLNote bg={ST.warningSoft} bd={`${ST.warning}33`}>
              <B>Being evaluated.</B> Your last submission is being checked.
            </SLNote>
          ) : null}
          {graded && role === 'assessment' && nLearn && learned < nLearn && !open ? (
            <SLNote bg={ST.warningSoft} bd={`${ST.warning}33`}>
              <B>
                You’ve done {learned} of {nLearn} learning items.
              </B>{' '}
              If you already know this module you can take it now; otherwise finish the content
              first.
            </SLNote>
          ) : null}
          {lastChance && !p.courseEnd ? (
            <SLNote bg={ST.dangerSoft} bd={`${ST.danger}33`}>
              <B>This is your last attempt for now.</B> If it doesn’t clear, {policyLine(rules)}.
            </SLNote>
          ) : null}
          {b.window.not_started ? (
            <SLNote bg={T.surfaceAlt} bd={T.line}>
              <B>This assessment hasn’t opened yet.</B>
            </SLNote>
          ) : b.window.closed ? (
            <SLNote bg={T.surfaceAlt} bd={T.line}>
              <B>This assessment has closed.</B>
            </SLNote>
          ) : null}
          {outcomes.length ? <SLOutcomes rows={outcomes} /> : null}
          <SLOutcomes
            heading="Before you start"
            rows={beforeYouStart(b).map((t) => ['✓', t, ST.success] as [string, string, string])}
            {...(graded && howGraded(b) ? { foot: `How it’s graded: ${howGraded(b) ?? ''}` } : {})}
          />
          <SLOutcomes
            heading="Rules and proctoring"
            rows={rulesList.map((r, i) => [`${i + 1}.`, r, T.line] as [string, string, string])}
            foot={
              graded
                ? timed
                  ? `Duration: ${Math.round((a?.time_limit_sec ?? 0) / 60)} min`
                  : 'Duration: No time limit'
                : 'Practice set · not marked, doesn’t use an attempt.'
            }
          />
        </>
      }
      foot={
        <>
          {practiceUndone && !open ? (
            <SLGhost
              label="Practise first"
              onPress={() => p.openStep({ kind: 'block', blockId: practiceUndone.id })}
            />
          ) : lastResult && !open ? (
            <SLGhost label="Last result" onPress={lastResult} />
          ) : null}
          <Cta
            label={startLabel}
            color={kc.solid}
            disabled={(!playable && !webOnly) || notOpen || outOfTries}
            onPress={() =>
              webOnly
                ? showAlert(WEB_ONLY_VIDEO_MSG, undefined, 'Video Assessment')
                : A.startAttempt(part.id, b.id)
            }
          />
        </>
      }
    />
  );
};

// ═════════════════════════ Result (§13) ═════════════════════════

type ResultProps = Omit<IntroProps, 'block'> & { attemptId: number };

export const ResultPane = (p: ResultProps): JSX.Element => {
  const { path, part, tone, insets, attemptId, actions: A } = p;
  const q = useSLResult(attemptId);
  const r = q.data;
  const rules = rulesOf(path);
  const ur = p.courseEnd
    ? {
        pass: rules.pass_pct,
        floor: rules.retest_floor,
        budget: path.flow?.course_end?.budget ?? rules.course_end_budget,
      }
    : unitRulesOf(path, part);
  const block = r ? part.blocks.find((b) => b.id === r.block_id) : undefined;
  const role = block ? roleOf(block) : 'assessment';
  const graded = block ? isGraded(block) : true;
  const title = p.courseEnd ? 'Course-end assessment' : moduleLabel(part);
  const openDeck = (blockId: number): void => {
    if (findBlock(path, blockId)) A.openDeck(blockId);
  };
  // Integrity only for a graded, proctored activity. A practice / catch-up practice block can still
  // carry its module's proctoring flag, but it isn't proctored — no integrity there (ISS_061).
  const proctored = graded && !!block?.assessment?.proctoring?.enabled;
  // Marks under the % like the web (ISS_071); adaptive scores are on served questions only.
  const marksSub =
    r?.max_score && !r.adaptive ? `${fmtMarks(r.score)}/${fmtMarks(r.max_score)}` : undefined;

  // A polled result that just became released → reload the path so the decision shows.
  const releasedRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (!r) return;
    if (releasedRef.current === false && r.released) A.refresh();
    releasedRef.current = r.released;
  }, [r, A]);

  if (!r)
    return (
      <SLPage
        kicker="Result"
        title={title}
        onBack={p.onBack}
        insets={insets}
        body={
          q.isError ? (
            <View style={slStyles.card}>
              <Text style={mTitle(17)}>Couldn’t load this result</Text>
              <Text style={[mBody(), { marginTop: 6 }]}>Check your connection and try again.</Text>
            </View>
          ) : (
            <View style={[slStyles.card, { alignItems: 'center', paddingVertical: 28 }]}>
              <ActivityIndicator color={tone.solid} />
            </View>
          )
        }
        foot={
          q.isError ? (
            <Cta label="Try again" color={tone.solid} onPress={() => void q.refetch()} />
          ) : null
        }
      />
    );

  // ── Not released yet ──
  if (!r.released) {
    const polling = q.polling;
    return (
      <SLPage
        kicker="Being evaluated"
        title={title}
        kc={ST.warning}
        onBack={p.onBack}
        insets={insets}
        body={
          <>
            <View style={[slStyles.card, { alignItems: 'center', paddingVertical: 24, gap: 10 }]}>
              {polling ? (
                <ActivityIndicator color={ST.warning} />
              ) : (
                <Icon.clock size={26} color={ST.warning} />
              )}
              <Text style={mTitle(17)}>
                {polling ? 'Evaluating your answers…' : 'Result not available yet'}
              </Text>
              <Text style={[mBody(), { textAlign: 'center' }]}>
                {r.message ||
                  (polling
                    ? 'This usually takes under a minute. You can stay here or come back later.'
                    : 'Your submission has been received. Check back later for your result.')}
              </Text>
              {!polling && q.dataUpdatedAt ? (
                <Text style={[mBody(11), { color: T.mutedSoft }]}>
                  Checked at {new Date(q.dataUpdatedAt).toLocaleTimeString()} — not released yet.
                </Text>
              ) : null}
            </View>
            <AutoSubmitNote r={r} />
            <TimeCard r={r} />
          </>
        }
        foot={
          <>
            <SLGhost label="Back to path" onPress={p.onBack} />
            {!polling ? (
              <Cta
                label="Check again"
                color={tone.solid}
                onPress={() => {
                  void q.refetch();
                  A.refresh();
                }}
              />
            ) : null}
          </>
        }
      />
    );
  }

  const pct = r.score_pct ?? 0;
  const items = r.items ?? [];
  const bars = topicRows(r);
  const correct = r.summary?.correct ?? items.filter((i) => i.is_correct).length;
  const total = r.summary?.total ?? items.length;

  // ── Practice / catch-up practice head ──
  if (!graded) {
    const all = total > 0 && correct === total;
    const next = (): void => p.goCurrent();
    return (
      <SLPage
        kicker={role === 'catchup' ? 'Catch-up practice' : 'Practice · not marked'}
        title={title}
        kc={tone.ink}
        onBack={p.onBack}
        insets={insets}
        body={
          <>
            <SLResultHead
              pct={total ? (correct / total) * 100 : 0}
              ring={pctCol(total ? (correct / total) * 100 : 0, ur.pass, ur.floor)}
              kicker={role === 'catchup' ? 'Catch-up practice' : 'Practice'}
              kickColor={tone.ink}
              title={`${correct} of ${total} right`}
              text={`Practice isn’t marked and doesn’t use an attempt. ${all ? 'You’re ready for what comes next.' : 'The explanations below are the quickest way to close the gaps.'}`}
              sub={marksSub ?? `${correct}/${total}`}
              tone={tone}
            />
            {bars.length ? (
              <SLBars rows={bars} heading="How you did by topic" pass={ur.pass} floor={ur.floor} />
            ) : null}
            {r.block_type === 'objective' ? (
              <SLObjectiveResult
                r={r}
                tone={tone}
                bars={bars}
                pass={ur.pass}
                floor={ur.floor}
                proctored={proctored}
              />
            ) : (
              <>
                <TimeCard r={r} />
                <SLTypeResult r={r} tone={tone} />
                {proctored ? <SLIntegrity r={r} /> : null}
              </>
            )}
          </>
        }
        foot={
          <Cta
            label={role === 'catchup' ? 'Next step' : 'Continue to the assessment'}
            color={tone.solid}
            onPress={next}
          />
        }
      />
    );
  }

  // ── Graded head: needs the decision from the path ──
  const ce = path.flow?.course_end;
  const decided = p.courseEnd
    ? (ce?.attempts ?? []).find((a) => a.attempt_id === attemptId)
    : part.flow?.attempts.find((a) => a.attempt_id === attemptId);
  const atts = p.courseEnd ? (ce?.attempts ?? []) : (part.flow?.attempts ?? []);
  const isLast = atts.length > 0 && atts[atts.length - 1]?.attempt_id === attemptId;
  const units = unitParts(path);
  const idx = units.findIndex((u) => u.id === part.id);
  const nextU = units[idx + 1];
  let d: string | null = decided?.decision ?? null;
  if (p.courseEnd && !d)
    d = r.passed
      ? 'passed'
      : ce?.status === 'stuck' || ce?.status === 'review_requested'
        ? 'stuck'
        : 'review';
  const weak = (part.flow?.weak_topics ?? []).map((t) => t.name);
  const wt = weak.length
    ? weak
    : bars.filter((b) => b.total && (b.correct / b.total) * 100 < ur.pass).map((b) => b.name);
  const col =
    d === 'cleared' || d === 'passed' ? ST.success : d === 'stuck' ? ST.danger : ST.warning;
  const k = atts.findIndex((a) => a.attempt_id === attemptId) + 1 || atts.length + 1;

  let head: { kicker: string; title: string; text: string };
  if (!d)
    head = {
      kicker: 'Result',
      title: 'Updating your path…',
      text: `You scored ${pctRound(pct)}%.`,
    };
  else if (d === 'cleared')
    head = {
      kicker: `Module ${part.unit_no} · cleared`,
      title: nextU
        ? `Module ${part.unit_no} is yours. Module ${nextU.unit_no} is open.`
        : `Module ${part.unit_no} is yours. That was the last module.`,
      text: `You scored ${pctRound(pct)}%, above the ${ur.pass}% mark.${(part.flow?.shaky_topics.length ?? 0) > 0 ? ' A topic you only just got is on your review list.' : ''}`,
    };
  else if (d === 'retest')
    head = {
      kicker: 'Not cleared yet · close',
      title: `Close. A short retest on ${topicsHeadline(wt)} and you’re through.`,
      text: `${pctRound(pct)}% is between ${ur.floor}% and ${ur.pass}%, so the next step is another, shorter assessment with new questions, only on what you missed.`,
    };
  else if (d === 'catchup')
    head = {
      kicker: 'Not cleared yet',
      title: `Let’s rebuild ${topicsHeadline(wt)} before the next attempt.`,
      text: `At ${pctRound(pct)}%, another test straight away won’t help much. A catch-up on this module comes first, then a reassessment with new questions.`,
    };
  else if (d === 'passed')
    head = {
      kicker: 'Course complete',
      title: `You’ve completed the course`,
      text: `${pctRound(pct)}% across all ${units.length} modules, above the ${ur.pass}% mark. Every module cleared, and the course-end check passed.`,
    };
  else if (d === 'review') {
    const n = (ce?.flagged_topics ?? []).length;
    head = {
      kicker: 'Not passed yet',
      title: `${pctRound(pct)}%. Review ${n} topic${n === 1 ? '' : 's'}, then retake.`,
      text: 'The retake has new questions. It opens once you’ve gone back over the topics you missed.',
    };
  } else
    head = p.courseEnd
      ? {
          kicker: `Stuck · ${k} attempts`,
          title: `${k} tries at the course-end check without passing`,
          text: 'The next step is a different kind of help, or a review by your facilitator.',
        }
      : {
          kicker: `Stuck · ${k} attempts`,
          title: `${k} tries in, ${topicsHeadline(wt)} still ${isAre(wt)} landing.`,
          text: `That was attempt ${k} of ${ur.budget}. More of the same is unlikely to change it, so the next step is a different kind of help.`,
        };

  // Next-step card + footer
  let next: ReactNode = null;
  let foot: ReactNode;
  if (decided && !isLast) {
    next = (
      <SLNote bg={T.surfaceAlt} bd={T.line}>
        An earlier attempt.
      </SLNote>
    );
    foot = <Cta label="Go to the current step" color={tone.solid} onPress={p.goCurrent} />;
  } else if (!d) {
    foot = <Cta label="Refresh" color={tone.solid} onPress={A.refresh} />;
  } else if (d === 'cleared') {
    const allClear = units.every((u) => statusOf(u) === 'cleared');
    next = (
      <SLRuleCard bg={ST.successSoft} bd={`${ST.success}55`}>
        <RuleTitle>
          {nextU
            ? `Next: Module ${nextU.unit_no} · ${nextU.title}`
            : allClear
              ? 'Every module is cleared'
              : 'A module you moved on from is still open'}
        </RuleTitle>
      </SLRuleCard>
    );
    foot =
      nextU && statusOf(nextU) !== 'locked' ? (
        <Cta
          label={`Start Module ${nextU.unit_no}`}
          color={ST.success}
          onPress={() => p.goPart(nextU.id)}
        />
      ) : !nextU && allClear && courseEndPart(path) ? (
        <Cta label="Go to course-end assessment" color={ST.success} onPress={p.goFinal} />
      ) : (
        <Cta label="Back to the path" color={ST.success} onPress={p.goPath} />
      );
  } else if (d === 'retest') {
    next = (
      <SLRuleCard bg={ST.warningSoft} bd={`${ST.warning}55`}>
        <RuleTitle>Another assessment: a focused retest</RuleTitle>
        <RuleBody>
          New questions on {slJoin(wt) || 'what you missed'}. Skim the decks again first if you
          like.
        </RuleBody>
      </SLRuleCard>
    );
    foot = <Cta label="Start retest" color={ST.warning} onPress={p.goCurrent} />;
  } else if (d === 'catchup') {
    // Only the round THIS try opened — not every round so far (ISS_008). The server drops decks
    // for topics that aren't selected, so these are the real steps.
    const round = catchupRoundForAttempt(part, attemptId);
    const steps = round.length
      ? round
      : blocksByRole(part, 'catchup').filter((b) => b.state !== 'locked' && !b.progress.completed);
    next = (
      <SLRuleCard bg={ST.warningSoft} bd={`${ST.warning}55`}>
        <RuleTitle>Your catch-up is ready</RuleTitle>
        <RuleBody last="chips">
          {steps.length} {steps.length === 1 ? 'step' : 'steps'} reviewing this module. Focus on{' '}
          {slJoin(part.flow?.catchup_topics?.map((t) => t.name) ?? wt) || 'what you missed'}. It
          ends in a reassessment with new questions.
        </RuleBody>
        {steps.map((s2) => (
          <View
            key={s2.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 }}
          >
            <SLStepIcon state={s2.progress.completed ? 'done' : 'todo'} tone={tone} size={15} />
            <Text
              style={{ flex: 1, minWidth: 0, fontSize: 12, fontFamily: FONTS.sans, color: T.ink }}
            >
              {s2.title}
            </Text>
          </View>
        ))}
      </SLRuleCard>
    );
    foot = <Cta label="Start catch-up" color={ST.warning} onPress={p.goCurrent} />;
  } else if (d === 'passed') {
    foot = (
      <>
        <SLGhost label="Path" onPress={p.goPath} />
        <Cta label="Back to the course page" color={ST.success} onPress={p.onBack} />
      </>
    );
  } else if (d === 'review') {
    foot = <Cta label="Review the topics" color={ST.warning} onPress={p.goFinal} />;
  } else {
    next = (
      <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
        <RuleTitle>Let’s change the approach</RuleTitle>
      </SLRuleCard>
    );
    foot = (
      <Cta
        label="See what’s next"
        color={ST.danger}
        onPress={() => (p.courseEnd ? p.goFinal() : p.openStep({ kind: 'stuck' }))}
      />
    );
  }

  return (
    <SLPage
      kicker={`Attempt ${k} · ${ROLE_LABEL[role] ?? 'Assessment'}`}
      title={title}
      kc={col}
      onBack={p.onBack}
      insets={insets}
      body={
        <>
          <SLResultHead
            pct={pct}
            ring={col}
            kicker={head.kicker}
            kickIcon={d === 'stuck'}
            kickColor={col}
            title={head.title}
            text={head.text}
            sub={
              marksSub ??
              (total && ['objective', 'coding'].includes(r.block_type)
                ? `${correct}/${total}`
                : undefined)
            }
            tone={tone}
          />
          {next}
          {bars.length ? (
            <SLBars rows={bars} heading="How you did by topic" pass={ur.pass} floor={ur.floor} />
          ) : null}
          {atts.length > 1 ? (
            <SLTrend
              atts={atts.map((a) => ({
                pct: a.pct,
                label:
                  a.role === 'assessment'
                    ? 'Module'
                    : a.role === 'retest'
                      ? 'Retest'
                      : a.role === 'course_end'
                        ? 'End'
                        : 'Reass.',
              }))}
              pass={ur.pass}
              floor={ur.floor}
            />
          ) : null}
          <SLSinceLast r={r} />
          <SLNextSteps r={r} onOpenDeck={openDeck} />
          <AutoSubmitNote r={r} />
          {r.block_type === 'objective' ? (
            <SLObjectiveResult
              r={r}
              tone={tone}
              bars={bars}
              pass={ur.pass}
              floor={ur.floor}
              proctored={proctored}
            />
          ) : (
            <>
              <TimeCard r={r} />
              <SLTypeResult r={r} tone={tone} />
              {/* Proctoring log for the other types too, when the activity is proctored (ISS_074). */}
              {proctored ? <SLIntegrity r={r} /> : null}
            </>
          )}
        </>
      }
      foot={foot}
    />
  );
};

/** Why the attempt was submitted for the student (§12): the web keeps this locally; the result's
 *  `submit_type` + `proctor.counts` carry the same facts, so it also shows on another device. */
const autoSubmitReason = (r: SLResult): string | null => {
  if (r.submit_type === 'timeout') return 'This was submitted automatically when time ran out.';
  if (r.submit_type === 'system')
    return 'This was submitted automatically because it was opened more times than allowed.';
  if (r.submit_type !== 'proctor') return null;
  const n = r.proctor?.counts?.tab_switch ?? 0;
  return n > 0
    ? `This was submitted automatically because you left the app ${n} time${n === 1 ? '' : 's'}.`
    : 'This was submitted automatically after reaching a proctoring limit.';
};

const AutoSubmitNote = ({ r }: { r: SLResult }): JSX.Element | null => {
  const text = autoSubmitReason(r);
  if (!text) return null;
  return (
    <View
      style={[
        slStyles.card,
        {
          flexDirection: 'row',
          gap: 8,
          backgroundColor: ST.warningSoft,
          borderColor: `${ST.warning}44`,
        },
      ]}
    >
      <Icon.info size={14} color={ST.warning} style={{ marginTop: 1 }} />
      <Text style={[mBody(12.5), { flex: 1, color: T.ink }]}>{text}</Text>
    </View>
  );
};

const TimeCard = ({ r }: { r: SLResult }): JSX.Element | null => {
  const t = r.timing;
  if (!t && !r.time_spent_sec) return null;
  // The attempt's own time can be ahead of the per-question sum (reading, device check …) — one
  // shared total, so this card and the per-type tiles never disagree (ISS_062).
  const total = resultTotalSec(r);
  // A case study is one question — "per question" would equal the total. Per message instead
  // (ISS_079).
  const messages = (r.case_study?.turns ?? []).filter(
    (x) => x.role === 'student' || x.role === 'user',
  ).length;
  const per: [string, string] =
    r.block_type === 'case_study'
      ? ['Per message', messages ? fmtDur(total / messages) : '–']
      : [
          'Avg / question',
          fmtDur(t?.answered ? total / t.answered : (t?.avg_per_question_sec ?? 0)),
        ];
  const rows: [string, string][] = [
    ['Total', fmtDur(total)],
    per,
    ['Time limit', t?.time_limit_sec ? `${Math.round(t.time_limit_sec / 60)} min` : 'None'],
  ];
  return (
    <View style={[slStyles.card, { flexDirection: 'row', gap: 8 }]}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flex: 1 }}>
          <Text style={mk(T.mutedSoft)}>{k}</Text>
          <Text style={{ fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 }}>
            {v}
          </Text>
        </View>
      ))}
    </View>
  );
};

// ═════════════════════════ Stuck view (§15) ═════════════════════════

/** Topic × try table. Needs every decided try's result. */
const useTryResults = (attemptIds: number[]): (SLResult | undefined)[] =>
  useQueries({
    queries: attemptIds.map((id) => ({
      queryKey: selfLearnKeys.result(id),
      queryFn: () => selfLearnApi.getResult(id),
      staleTime: 60_000,
      meta: { silent: true },
    })),
  }).map((q) => q.data);

const StuckPane = (p: IntroProps & { carriedRetry: SLBlock | null }): JSX.Element => {
  const { path, part, tone, insets, actions: A } = p;
  const rules = rulesOf(path);
  const fac = facOf(rules);
  const ur = unitRulesOf(path, part);
  const flow = part.flow;
  const atts = flow?.attempts ?? [];
  const results = useTryResults(atts.map((a) => a.attempt_id));
  const s = statusOf(part);
  const carried = s === 'carried';
  const block = rules.policy === 'block';
  const units = unitParts(path);
  const idx = units.findIndex((u) => u.id === part.id);
  const nextU = units[idx + 1];
  const weak = (flow?.weak_topics ?? []).map((t) => t.name);
  const last = atts[atts.length - 1];
  const kick = carried
    ? 'Moved on · not cleared'
    : s === 'blocked' || (block && s === 'review_requested')
      ? `Blocked · ${atts.length} attempts`
      : `Stuck · ${atts.length} attempts`;
  // The server's per-topic marks, one row per topic however often it's reported (ISS_009).
  const perTry = results.map((r) => (r?.released ? topicRows(r) : []));
  const nameKey = (n: string): string => n.trim().replace(/\s+/g, ' ').toLowerCase();
  const topicMap = new Map<string, string>();
  perTry.forEach((t) => t.forEach((x) => topicMap.set(nameKey(x.name), x.name)));
  const topics = [...topicMap.entries()];
  const headTopics = weak.length ? weak : [];
  const courseEnd = !!courseEndPart(path);

  return (
    <SLPage
      kicker={kick}
      title={moduleLabel(part)}
      kc={ST.danger}
      onBack={p.onBack}
      insets={insets}
      body={
        <>
          <SLResultHead
            pct={last?.pct ?? 0}
            ring={ST.danger}
            kicker={kick}
            kickIcon
            kickColor={ST.danger}
            title={`${topicsHeadline(headTopics)} ${isAre(headTopics)} landing yet`}
            text={`${progressLine(atts, ur.pass)} None of these attempts go on your record.`}
            sub={`try ${atts.length}`}
            tone={tone}
          />
          {topics.length ? (
            <View style={slStyles.card}>
              <Text
                style={{ fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 8 }}
              >
                Across your attempts
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 6 }}>
                <Text style={[mk(T.mutedSoft), { flex: 1 }]}>Topic</Text>
                {atts.map((a, j) => (
                  <Text
                    key={a.attempt_id}
                    onPress={() =>
                      p.openStep({ kind: 'result', attemptId: a.attempt_id, from: 'stuck' })
                    }
                    style={[mk(tone.ink), { width: 40, textAlign: 'right' }]}
                  >
                    #{j + 1}
                  </Text>
                ))}
              </View>
              {topics.map(([key, t]) => (
                <View
                  key={key}
                  style={{
                    flexDirection: 'row',
                    gap: 6,
                    alignItems: 'center',
                    paddingVertical: 9,
                    borderTopWidth: 1,
                    borderTopColor: T.lineSoft,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 12,
                      lineHeight: 16,
                      fontFamily: FONTS.sans,
                      color: T.ink,
                    }}
                  >
                    {t}
                  </Text>
                  {perTry.map((rows, j) => {
                    const v = rows.find((x) => nameKey(x.name) === key);
                    const pc = v ? topicPct(v) : null;
                    return (
                      <Text
                        key={j}
                        style={{
                          width: 40,
                          textAlign: 'right',
                          fontFamily: FONTS.monoBold,
                          fontSize: 11.5,
                          color: pc == null ? T.mutedSoft : pctCol(pc, ur.pass, ur.floor),
                        }}
                      >
                        {v ? `${fmtMarks(v.correct)}/${fmtMarks(v.total)}` : '—'}
                      </Text>
                    );
                  })}
                </View>
              ))}
              <Text style={[mBody(11), { marginTop: 6 }]}>
                Tap #k to open that attempt’s result.
              </Text>
            </View>
          ) : null}
          {carried ? (
            <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
              <RuleTitle size={13.5}>You’ve already moved on from this module</RuleTitle>
              <RuleBody last="buttons">
                Module {part.unit_no} stays on your path as not cleared
                {courseEnd ? ', and the course-end assessment opens once it is.' : '.'}
              </RuleBody>
              <View style={{ gap: 8 }}>
                {p.carriedRetry ? (
                  <FullBtn
                    label="Retry now"
                    color={ST.danger}
                    onPress={() => p.openStep({ kind: 'block', blockId: p.carriedRetry!.id })}
                  />
                ) : null}
                <FullBtn label="Back to the path" color={ST.danger} ghost onPress={p.goPath} />
              </View>
            </SLRuleCard>
          ) : !block ? (
            <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
              <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>Your college’s rule</Text>
              <RuleTitle size={13.5}>
                You can move on{nextU ? ` to Module ${nextU.unit_no}` : ''}
              </RuleTitle>
              <RuleBody last="buttons">
                Module {part.unit_no} stays on your path marked <B>not cleared</B>.{' '}
                {weak.length ? slJoin(weak) : 'These topics'} go{weak.length === 1 ? 'es' : ''} on
                your review list, and your facilitator can see where you got stuck
                {courseEnd
                  ? `, and the course-end assessment opens only once Module ${part.unit_no} is cleared`
                  : ''}
                .
              </RuleBody>
              {flow?.can_move_on ? (
                <FullBtn
                  label={nextU ? `Move on to Module ${nextU.unit_no}` : 'Close this module for now'}
                  color={ST.danger}
                  leading={Icon.forward}
                  onPress={() => A.moveOn(part.id)}
                />
              ) : null}
            </SLRuleCard>
          ) : (
            <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
              <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>Your college’s rule</Text>
              <RuleTitle size={13.5}>
                {nextU
                  ? `Module ${nextU.unit_no} opens once Module ${part.unit_no} is cleared`
                  : `Module ${part.unit_no} has to be cleared`}
              </RuleTitle>
              <RuleBody last="buttons">
                Your college keeps you on this module until it’s cleared or {fac} reviews it.
                Modules you’ve cleared and your review list stay open meanwhile.
              </RuleBody>
              {flow?.review_status === 'requested' || s === 'review_requested' ? (
                <SLPendingBox count={atts.length} fac={fac} />
              ) : (
                <View style={{ gap: 8 }}>
                  {flow?.review_status === 'declined' ? (
                    <Text style={mBody(12)}>
                      {fac.charAt(0).toUpperCase() + fac.slice(1)} looked at your last request and
                      kept the module as it is.
                    </Text>
                  ) : null}
                  <FullBtn
                    label={`Ask ${fac} to review`}
                    color={ST.danger}
                    disabled={!flow?.can_request_review}
                    onPress={() => A.requestReview(part.id)}
                  />
                </View>
              )}
            </SLRuleCard>
          )}
        </>
      }
      foot={null}
    />
  );
};

// ═════════════════════════ Cleared summary ═════════════════════════

const ClearedPane = (p: IntroProps): JSX.Element => {
  const { path, part, tone, insets } = p;
  const ur = unitRulesOf(path, part);
  const atts = part.flow?.attempts ?? [];
  const clearing = atts.find((a) => a.decision === 'cleared') ?? atts[atts.length - 1];
  const res = useSLResult(clearing?.attempt_id ?? null);
  const n = atts.length;
  const [, nLearn] = learnDone(part);
  const best = part.flow?.best_pct ?? clearing?.pct ?? 0;
  const k = unitCta(
    {
      path,
      tone,
      openStep: p.navOpen,
      goPart: p.goPart,
      goPath: p.goPath,
      goFinal: p.goFinal,
    },
    part,
  );
  const bars = res.data?.released ? topicRows(res.data) : [];
  return (
    <SLPage
      kicker={`Module ${part.unit_no} · cleared`}
      title={partTitle(part) || 'Everything stays open to revise'}
      kc={ST.success}
      onBack={p.onBack}
      insets={insets}
      body={
        <>
          <SLResultHead
            pct={best}
            ring={ST.success}
            kicker={`Module ${part.unit_no} · cleared`}
            kickColor={ST.success}
            title={`Cleared${n > 1 ? ` on attempt ${n}` : ' first time'}`}
            text={`${nLearn} learning items, ${n} attempt${n === 1 ? '' : 's'}, best score ${pctRound(best)}%. Everything stays open here to revise.`}
            sub="best"
            tone={tone}
          />
          {bars.length ? (
            <SLBars
              rows={bars}
              heading="Where you finished"
              sub={
                (part.flow?.shaky_topics.length ?? 0) > 0
                  ? 'Topics you only just got are on your review list.'
                  : null
              }
              pass={ur.pass}
              floor={ur.floor}
            />
          ) : null}
          {n > 1 ? (
            <SLTrend
              atts={atts.map((a) => ({
                pct: a.pct,
                label:
                  a.role === 'assessment' ? 'Module' : a.role === 'retest' ? 'Retest' : 'Reass.',
              }))}
              pass={ur.pass}
              floor={ur.floor}
            />
          ) : null}
        </>
      }
      foot={<Cta label={k.label} color={k.col} onPress={k.act} />}
    />
  );
};

// ═════════════════════════ Router ═════════════════════════

export const StepView = (
  p: UnitNavProps & {
    partId: number;
    step: SLStepRef;
    insets: EdgeInsets;
    actions: StepActions;
  },
): JSX.Element => {
  const { path, step } = p;
  const part = path.parts.find((x) => x.id === p.partId);
  if (!part) return <></>;
  const common: Omit<IntroProps, 'block'> = {
    path,
    part,
    tone: p.tone,
    insets: p.insets,
    onBack: () => p.goPart(part.id),
    actions: p.actions,
    openStep: (s) => p.openStep(part.id, s),
    goCurrent: () => p.openStep(part.id, null),
    goPart: p.goPart,
    goPath: p.goPath,
    goFinal: p.goFinal,
    navOpen: p.openStep,
  };

  if (step.kind === 'result')
    return (
      <ResultPane
        {...common}
        attemptId={step.attemptId}
        // Opened from the stuck page → back returns there, not to the module (ISS_034).
        onBack={
          step.from === 'stuck' ? () => p.openStep(part.id, { kind: 'stuck' }) : common.onBack
        }
      />
    );
  if (step.kind === 'cleared') return <ClearedPane {...common} block={part.blocks[0] as SLBlock} />;
  if (step.kind === 'stuck') {
    const s = statusOf(part);
    const cur = part.flow?.current_block_id;
    const retry =
      s === 'carried' && cur
        ? (part.blocks.find((b) => b.id === cur && roleOf(b) !== 'stuck') ?? null)
        : null;
    if (!isStuckish(s) && s !== 'carried')
      return (
        <SLPage
          kicker="Module"
          title={moduleLabel(part)}
          onBack={common.onBack}
          insets={p.insets}
          body={
            <View style={slStyles.card}>
              <Text style={mTitle(17)}>Not stuck — keep going.</Text>
            </View>
          }
          foot={
            <Cta label="Go to the current step" color={p.tone.solid} onPress={common.goCurrent} />
          }
        />
      );
    return <StuckPane {...common} block={part.blocks[0] as SLBlock} carriedRetry={retry} />;
  }
  const block = part.blocks.find((b) => b.id === step.blockId);
  if (!block) return <></>;
  return <AssessmentIntro {...common} block={block} />;
};

export type { IntroProps };
