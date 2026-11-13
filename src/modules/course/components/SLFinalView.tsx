// Self-learning COURSE-END pages (handoff §15 "Course-end", CourseEndView on the web):
//   locked            → which modules still block it
//   result            → one attempt's result (shared ResultPane)
//   passed            → course complete
//   stuck / requested → flagged topics + facilitator review
//   review            → the review gate (retake locked until every flagged topic is ticked)
//   open / retake     → the intro (shared AssessmentIntro) for the current try
import { Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import {
  COURSE_END_LABEL,
  courseEndPart,
  facOf,
  isGraded,
  pctRound,
  rulesOf,
  unitParts,
  moduleLabel,
  partTitle,
} from '../selflearn/flow';
import type { SLFlaggedTopic, SLPath } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { mBody, mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import {
  FullBtn,
  RuleBody,
  RuleTitle,
  SLPendingBox,
  SLResultHead,
  SLRuleCard,
} from './SLStepParts';
import { AssessmentIntro, ResultPane, SLPage, type StepActions } from './SLStepView';
import { SLGroup, SLRow, type SLStepRef } from './SLUnitView';

export interface FinalActions extends StepActions {
  goPath: () => void;
  goPart: (partId: number) => void;
  /** Open a course-end result (null → the course-end page). */
  goFinal: (attemptId?: number | null) => void;
  /** Open a flagged topic's deck in review mode, returning here. */
  reviewTopic: (f: SLFlaggedTopic) => void;
  markTopic: (f: SLFlaggedTopic) => void;
  navOpen: (partId: number, step: SLStepRef | null) => void;
  /** Back to the course page. */
  onExit: () => void;
}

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

export const FinalView = ({
  path,
  courseName,
  tone,
  insets,
  attemptId,
  actions: A,
}: {
  path: SLPath;
  courseName: string;
  tone: Tone;
  insets: EdgeInsets;
  attemptId: number | null;
  actions: FinalActions;
}): JSX.Element => {
  const rules = rulesOf(path);
  const fac = facOf(rules);
  const ce = path.flow?.course_end;
  const part = courseEndPart(path);
  const N = unitParts(path).length;
  const title = 'Course-end assessment';

  if (!ce || !part)
    return (
      <SLPage
        kicker="Course-end"
        title={title}
        onBack={A.goPath}
        insets={insets}
        body={
          <View style={slStyles.card}>
            <Text style={mTitle(17)}>This path has no course-end assessment.</Text>
          </View>
        }
        foot={<Cta label="Back to your path" color={tone.solid} onPress={A.goPath} />}
      />
    );

  const shared = {
    path,
    part,
    tone,
    insets,
    onBack: () => (attemptId ? A.goFinal(null) : A.goPath()),
    actions: A,
    openStep: (s: SLStepRef) => (s.kind === 'result' ? A.goFinal(s.attemptId) : A.goFinal(null)),
    goCurrent: () => A.goFinal(null),
    goPart: A.goPart,
    goPath: A.goPath,
    goFinal: () => A.goFinal(null),
    navOpen: A.navOpen,
    courseEnd: true,
  };

  if (attemptId) return <ResultPane {...shared} attemptId={attemptId} />;

  const flagged = ce.flagged_topics ?? [];
  const pend = flagged.filter((f) => !f.done);
  const lastAtt = ce.attempts?.[ce.attempts.length - 1];
  const lastResult = lastAtt ? () => A.goFinal(lastAtt.attempt_id) : null;

  const topicRow = (f: SLFlaggedTopic): JSX.Element => (
    <View
      key={`${f.part_id}|${f.topic_id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: T.lineSoft,
      }}
    >
      <SLStepIcon state={f.done ? 'done' : 'todo'} tone={tone} size={20} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink }}>
          {f.name}
        </Text>
        <Text style={{ fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft }}>
          Module {f.unit_no}
          {partTitle({ title: path.parts.find((x) => x.id === f.part_id)?.title ?? '' })
            ? ` · ${partTitle({ title: path.parts.find((x) => x.id === f.part_id)?.title ?? '' })}`
            : ''}
        </Text>
      </View>
      {f.deck_block_id ? (
        <SLGhost
          label={f.done ? 'Review again' : 'Review'}
          h={32}
          fs={12}
          onPress={() => A.reviewTopic(f)}
        />
      ) : !f.done ? (
        <SLGhost label="Mark reviewed" h={32} fs={12} onPress={() => A.markTopic(f)} />
      ) : null}
    </View>
  );

  const kicker = `Course-end · ${COURSE_END_LABEL[ce.status] ?? ''}`;

  // ══ Locked ══
  if (ce.status === 'locked')
    return (
      <SLPage
        kicker={kicker}
        title={title}
        onBack={A.goPath}
        insets={insets}
        body={
          <>
            <View style={slStyles.card}>
              <SLStepIcon state="locked" tone={tone} size={40} />
              <Text style={[mTitle(20), { marginTop: 12, marginBottom: 6 }]}>
                Opens when every module is cleared
              </Text>
              <Text style={mBody()}>
                Questions from across all {N} modules, {rules.pass_pct}% to complete the course.
                Modules you moved on from count as not cleared.
              </Text>
            </View>
            {ce.blocking_units.length ? (
              <SLGroup label="Still to clear" right={`${ce.blocking_units.length}`}>
                {ce.blocking_units.map((u) => (
                  <SLRow
                    key={u.part_id}
                    state={
                      u.status === 'locked'
                        ? 'locked'
                        : ['stuck', 'blocked', 'carried', 'review_requested'].includes(u.status)
                          ? 'stuck'
                          : 'todo'
                    }
                    title={moduleLabel(u)}
                    onPress={() => A.goPart(u.part_id)}
                    tone={tone}
                  />
                ))}
              </SLGroup>
            ) : null}
          </>
        }
        foot={<Cta label="Back to your path" color={tone.solid} onPress={A.goPath} />}
      />
    );

  // ══ Passed ══
  if (ce.status === 'passed')
    return (
      <SLPage
        kicker="Course complete"
        title={title}
        kc={ST.success}
        onBack={A.goPath}
        insets={insets}
        body={
          <SLResultHead
            pct={ce.best_pct ?? 0}
            ring={ST.success}
            kicker="Course complete"
            kickColor={ST.success}
            title={`You’ve completed ${courseName}`}
            text="Every module cleared and the course-end check passed."
            sub="best"
            tone={tone}
          />
        }
        foot={
          <>
            {lastResult ? <SLGhost label="See the breakdown" onPress={lastResult} /> : null}
            <Cta label="Back to the course page" color={ST.success} onPress={A.onExit} />
          </>
        }
      />
    );

  // ══ Stuck / review requested ══
  if (ce.status === 'stuck' || ce.status === 'review_requested')
    return (
      <SLPage
        kicker={`Stuck · ${ce.attempts_used} attempts`}
        title={title}
        kc={ST.danger}
        onBack={A.goPath}
        insets={insets}
        body={
          <>
            <SLResultHead
              pct={lastAtt?.pct ?? ce.best_pct ?? 0}
              ring={ST.danger}
              kicker={`Stuck · ${ce.attempts_used} attempts`}
              kickIcon
              kickColor={ST.danger}
              title="The course-end check isn’t passing yet"
              text={`Best ${pctRound(ce.best_pct)}%. The topics you missed last time are below; reviewing them is the best place to start.`}
              sub={`try ${ce.attempts_used}`}
              tone={tone}
            />
            {flagged.length ? (
              <View style={[slStyles.card, { paddingBottom: 6 }]}>
                <Text
                  style={{
                    fontSize: 13,
                    fontFamily: FONTS.sansBold,
                    color: T.ink,
                    marginBottom: 4,
                  }}
                >
                  Topics you missed last time
                </Text>
                {flagged.map(topicRow)}
              </View>
            ) : null}
            <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
              <RuleTitle size={13.5}>The course stays open until this passes</RuleTitle>
              <RuleBody last="buttons">
                There’s no next module to move to, so this works the same whatever your college’s
                module rule is: ask {fac} to review.
              </RuleBody>
              {ce.status === 'review_requested' || ce.review_status === 'requested' ? (
                <SLPendingBox count={ce.attempts_used} fac={fac} />
              ) : (
                <FullBtn
                  label={`Ask ${fac} to review`}
                  color={ST.danger}
                  disabled={ce.can_request_review === false}
                  onPress={() => A.requestReview(part.id)}
                />
              )}
            </SLRuleCard>
          </>
        }
        foot={null}
      />
    );

  // ══ Review gate ══
  if (ce.status === 'review')
    return (
      <SLPage
        kicker={kicker}
        title={title}
        kc={ST.warning}
        onBack={A.goPath}
        insets={insets}
        body={
          <View style={[slStyles.card, { paddingBottom: 6 }]}>
            <Text style={mk(ST.warning)}>Before you retake</Text>
            <Text style={[mTitle(20), { marginTop: 4, marginBottom: 6 }]}>
              Go back over {flagged.length} topic{flagged.length === 1 ? '' : 's'} you missed
            </Text>
            <Text style={[mBody(), { marginBottom: 8 }]}>
              Your last attempt was {pctRound(lastAtt?.pct ?? ce.best_pct)}%. Each topic opens its
              study deck; finishing the deck ticks it off here. The retake opens when every topic is
              ticked.
            </Text>
            {flagged.map(topicRow)}
          </View>
        }
        foot={
          <>
            {lastResult ? <SLGhost label="Last result" onPress={lastResult} /> : null}
            <SLButton
              label={`Retake · ${flagged.length - pend.length}/${flagged.length} reviewed`}
              color={tone.solid}
              disabled
              onPress={() => undefined}
              style={{ flex: 1 }}
            />
          </>
        }
      />
    );

  // ══ Open / retake → the intro for the current try ══
  const graded = part.blocks.filter(isGraded);
  const block =
    graded.find((b) => b.progress.open_attempt_id) ??
    graded.find(
      (b) => b.id === (ce.current_block_id ?? ce.next_block_id) && b.state !== 'locked',
    ) ??
    graded.find((b) => b.state !== 'locked') ??
    graded[0];
  if (!block)
    return (
      <SLPage
        kicker={kicker}
        title={title}
        onBack={A.goPath}
        insets={insets}
        body={
          <View style={slStyles.card}>
            <Text style={mTitle(17)}>Not open right now.</Text>
          </View>
        }
        foot={<Cta label="Back to your path" color={tone.solid} onPress={A.goPath} />}
      />
    );
  return <AssessmentIntro {...shared} onBack={A.goPath} block={block} />;
};
