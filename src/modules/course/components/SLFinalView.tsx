// Self-learning COURSE-END pages — 1:1 with the prototype's finalView:
//   not all units cleared → locked (what's still to clear)
//   result:<k>            → an attempt's result (by unit, trend, answers)
//   passed                → course complete
//   stuck (out of tries)  → flagged topics, what to try, facilitator review
//   flagged, unreviewed   → the review gate (retake locked until each topic's deck is done)
//   otherwise             → the intro (facts, what happens after)
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Icon } from '../Icons';
import {
  allCleared,
  deckItemId,
  finalBudget,
  finalLeft,
  finalPending,
  finalQuestions,
  SL_RULES,
  stepIndex,
  unitMeta,
} from '../selflearn/engine';
import type { SLCourse, SLFlaggedTopic, SLState, SLStep } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { mBody, mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import {
  B,
  OrHint,
  RuleBody,
  RuleTitle,
  SLBars,
  SLIntroCard,
  SLNote,
  SLOutcomes,
  SLPendingBox,
  SLResultHead,
  SLReviewAnswers,
  SLRuleCard,
  SLSuggestionCard,
  SLTrend,
  suggestionList,
  type SLSuggestion,
} from './SLStepParts';
import { SLFooter, SLGroup, SLRow, SLTopBar } from './SLUnitView';

export interface FinalActions {
  goPath: () => void;
  goUnit: (ui: number) => void;
  goFinal: (step?: SLStep) => void;
  /** Open a unit's study deck as a review returning here. */
  reviewDeck: (ui: number, itemId: string) => void;
  startFinal: () => void;
  finalOnceMore: (fromFaculty: boolean) => void;
  requestReview: () => void;
  doSuggestion: (g: SLSuggestion, topic: string) => void;
  /** Back to the course page. */
  onExit: () => void;
}

const Cta = ({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}): JSX.Element => (
  <SLButton label={label} color={color} onPress={onPress} arrow style={{ flex: 1 }} />
);

export const FinalView = ({
  course: cu,
  state: S,
  tone,
  insets,
  step,
  actions: A,
}: {
  course: SLCourse;
  state: SLState;
  tone: Tone;
  insets: EdgeInsets;
  step: SLStep | null;
  actions: FinalActions;
}): JSX.Element => {
  const F = S.final;
  const N = cu.units.length;
  const fac = cu.faculty;
  const all = allCleared(S);
  const tries = finalBudget(S);
  const attNo = F.attempts.length + 1;
  const last = F.attempts[F.attempts.length - 1];
  const pend = finalPending(S);
  const kick = `Course-end${F.passed ? ' · passed' : last ? ` · attempt ${Math.min(attNo, tries)} of ${tries}` : ''}`;
  const wrap = (body: ReactNode, foot: ReactNode): JSX.Element => (
    <>
      <SLTopBar
        kicker={kick}
        title="Whole-course check"
        onBack={A.goPath}
        kickColor={F.passed ? ST.success : tone.ink}
        topInset={insets.top}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={slStyles.stack}
        showsVerticalScrollIndicator={false}
      >
        {body}
      </ScrollView>
      {foot ? <SLFooter bottomInset={insets.bottom}>{foot}</SLFooter> : null}
    </>
  );
  const findAnyQ = (id: string) => cu.units.flatMap((x) => x.bank).find((q) => q.id === id);
  const lastResult = (): void => A.goFinal(`result:${F.attempts.length - 1}`);

  const topicRow = (f: SLFlaggedTopic, withBtn: boolean): JSX.Element => {
    const key = `${f.unit}|${f.topic}`;
    const done = !!F.reviewed[key];
    const unit = cu.units[f.unit];
    const id = unit ? deckItemId(unit, f.topic) : null;
    return (
      <View
        key={key}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: T.lineSoft,
        }}
      >
        <SLStepIcon state={done ? 'done' : 'todo'} tone={tone} size={20} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink }}>
            {f.topic}
          </Text>
          <Text style={{ fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft }}>
            Unit {f.unit + 1} · {unit?.name ?? ''}
          </Text>
        </View>
        {withBtn && id ? (
          <SLGhost
            label={done ? 'Review again' : 'Review'}
            h={32}
            fs={12}
            onPress={() => A.reviewDeck(f.unit, id)}
          />
        ) : null}
      </View>
    );
  };

  // ══ Locked ══
  if (!all) {
    const blocking = S.units.map((u, i) => ({ u, i })).filter(({ u }) => u.status !== 'cleared');
    return wrap(
      <>
        <View style={slStyles.card}>
          <SLStepIcon state="locked" tone={tone} size={40} />
          <Text style={[mTitle(20), { marginTop: 12, marginBottom: 6 }]}>
            Opens when every unit is cleared
          </Text>
          <Text style={mBody()}>
            {N * 2} questions from across the course, {SL_RULES.pass}% to complete it. Units you
            moved on from count as not cleared.
          </Text>
        </View>
        <SLGroup label="Still to clear" right={`${blocking.length}`}>
          {blocking.map(({ u, i }) => (
            <SLRow
              key={i}
              state={
                u.status === 'locked'
                  ? 'locked'
                  : u.status === 'carried' || u.next === 'stuck'
                    ? 'stuck'
                    : 'todo'
              }
              title={`Unit ${i + 1} · ${cu.units[i]?.name ?? ''}`}
              sub={unitMeta(u, S.policy).label}
              onPress={() => A.goUnit(i)}
              tone={tone}
            />
          ))}
        </SLGroup>
      </>,
      <Cta label="Back to your path" color={tone.solid} onPress={A.goPath} />,
    );
  }

  // ══ One attempt's result ══
  if (step && step.startsWith('result:')) {
    const k = stepIndex(step);
    const a = F.attempts[k];
    if (!a)
      return wrap(null, <Cta label="Back to your path" color={tone.solid} onPress={A.goPath} />);
    const isLast = k === F.attempts.length - 1;
    const d = a.decision;
    const col = d === 'passed' ? ST.success : d === 'stuck' ? ST.danger : ST.warning;
    const hd =
      d === 'passed'
        ? {
            kicker: 'Course complete',
            title: `You’ve completed ${cu.name}`,
            text: `${a.pct}% across all ${N} units, above the ${SL_RULES.pass}% mark. Every unit cleared, and the course-end check passed.`,
          }
        : d === 'review'
          ? {
              kicker: 'Not passed yet',
              title: `${a.pct}%. Review ${F.flagged.length} topic${F.flagged.length > 1 ? 's' : ''}, then retake.`,
              text: `The retake has new questions. It opens once you’ve gone back over the topics you missed${isLast ? '' : ' that time'}.`,
            }
          : {
              kicker: `Stuck · ${k + 1} attempts`,
              title: `${k + 1} tries at the course-end check without passing`,
              text: 'The next step is a different kind of help, or a review by your facilitator.',
            };
    const foot = !isLast ? (
      <Cta label="Back to the course-end" color={tone.solid} onPress={() => A.goFinal()} />
    ) : d === 'passed' ? (
      <>
        <SLGhost label="Path" onPress={A.goPath} />
        <Cta label="Back to the course page" color={ST.success} onPress={A.onExit} />
      </>
    ) : (
      <Cta
        label={d === 'review' ? 'Review the topics' : 'See what to try next'}
        color={col}
        onPress={() => A.goFinal()}
      />
    );
    return wrap(
      <>
        <SLResultHead
          pct={a.pct}
          ring={col}
          kicker={hd.kicker}
          kickColor={col}
          title={hd.title}
          text={hd.text}
          sub={`${a.correct}/${a.total}`}
          tone={tone}
        />
        {a.byUnit ? (
          <SLBars
            rows={Object.keys(a.byUnit).map((ui) => [
              `Unit ${+ui + 1} · ${cu.units[+ui]?.name ?? ''}`,
              a.byUnit![+ui]!,
            ])}
            heading="How you did by unit"
          />
        ) : null}
        {F.attempts.length > 1 ? <SLTrend atts={F.attempts} labelOf={() => 'End'} /> : null}
        <SLReviewAnswers key={step} a={a} findQ={findAnyQ} tone={tone} />
      </>,
      foot,
    );
  }

  // ══ Passed ══
  if (F.passed)
    return wrap(
      <SLResultHead
        pct={Math.max(...F.attempts.map((x) => x.pct))}
        ring={ST.success}
        kicker="Course complete"
        kickColor={ST.success}
        title={`You’ve completed ${cu.name}`}
        text="Every unit cleared and the course-end check passed. Decks and your review list stay open to revise."
        sub="best"
        tone={tone}
      />,
      <>
        <SLGhost label="Breakdown" onPress={lastResult} />
        <Cta label="Back to the course page" color={ST.success} onPress={A.onExit} />
      </>,
    );

  // ══ Stuck: out of course-end attempts ══
  if (last && last.decision === 'stuck' && finalLeft(S) <= 0) {
    const canBonus = Object.keys(F.suggestions).length > 0 && !F.bonusUsed;
    const topic = F.flagged[0]?.topic ?? cu.units[0]?.topics[0]?.name ?? cu.name;
    const pcts = F.attempts.map((x) => x.pct);
    return wrap(
      <>
        <SLResultHead
          pct={last.pct}
          ring={ST.danger}
          kicker={`Stuck · ${F.attempts.length} attempts`}
          kickIcon
          kickColor={ST.danger}
          title="The course-end check isn’t passing yet"
          text={`${pcts.join('% → ')}%. The topics you missed last time are below; reviewing them is the best place to start.`}
          sub={`try ${F.attempts.length}`}
          tone={tone}
        />
        {F.flagged.length > 0 ? (
          <View style={[slStyles.card, { paddingBottom: 6 }]}>
            <Text
              style={{ fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 4 }}
            >
              Topics you missed last time
            </Text>
            {F.flagged.map((f) => topicRow(f, true))}
          </View>
        ) : null}
        <SLSuggestionCard
          sugg={suggestionList(topic, F.attempts.length, fac)}
          doneMap={F.suggestions}
          bonusUsed={F.bonusUsed}
          onDo={(g) => A.doSuggestion(g, topic)}
          tone={tone}
        />
        <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
          <RuleTitle size={13.5}>The course stays open until this passes</RuleTitle>
          <RuleBody last="buttons">
            There’s no next unit to move to, so this works the same whatever your college’s unit
            rule is: earn one more attempt from a suggestion, or ask {fac} to review.
          </RuleBody>
          {F.request === 'pending' ? (
            <SLPendingBox
              count={F.attempts.length}
              fac={fac}
              onGrant={() => A.finalOnceMore(true)}
            />
          ) : (
            <View style={{ gap: 8 }}>
              {canBonus ? (
                <SLButton
                  label="Try once more"
                  color={ST.danger}
                  h={44}
                  fs={13.5}
                  onPress={() => A.finalOnceMore(false)}
                  style={{ width: '100%' }}
                />
              ) : null}
              {canBonus ? (
                <SLGhost
                  label={`Ask ${fac} to review`}
                  h={44}
                  fs={13.5}
                  onPress={A.requestReview}
                  style={{ width: '100%' }}
                />
              ) : (
                <SLButton
                  label={`Ask ${fac} to review`}
                  color={ST.danger}
                  h={44}
                  fs={13.5}
                  onPress={A.requestReview}
                  style={{ width: '100%' }}
                />
              )}
              {!canBonus && !F.bonusUsed ? <OrHint /> : null}
            </View>
          )}
        </SLRuleCard>
      </>,
      null,
    );
  }

  // ══ Review gate: flagged topics first ══
  if (last && pend.length) {
    return wrap(
      <View style={[slStyles.card, { paddingBottom: 6 }]}>
        <Text style={mk(ST.warning)}>Before you retake</Text>
        <Text style={[mTitle(20), { marginTop: 4, marginBottom: 6 }]}>
          Go back over {pend.length} topic{pend.length > 1 ? 's' : ''} you missed
        </Text>
        <Text style={[mBody(), { marginBottom: 8 }]}>
          Your last attempt was {last.pct}%. Each topic opens its study deck; finishing the deck
          ticks it off. The retake opens when every topic is ticked.
        </Text>
        {F.flagged.map((f) => topicRow(f, true))}
      </View>,
      <>
        <SLGhost label="Last result" onPress={lastResult} />
        <SLButton
          label={`Retake · ${F.flagged.length - pend.length}/${F.flagged.length} reviewed`}
          color={tone.solid}
          disabled
          onPress={() => undefined}
          style={{ flex: 1 }}
        />
      </>,
    );
  }

  // ══ Intro ══
  const nQ = finalQuestions(cu, S).length;
  return wrap(
    <>
      <SLIntroCard
        icon={Icon.trophy}
        iconTone={tone}
        title={last ? 'New questions across the whole course' : 'Bring the whole course together'}
        facts={[
          ['Questions', `${nQ}`],
          ['Pass mark', `${SL_RULES.pass}%`],
          ['Attempt', `${attNo} of ${tries}`],
          ['Covers', `All ${N} units`],
        ]}
      />
      {attNo >= tries ? (
        <SLNote bg={ST.dangerSoft} bd={`${ST.danger}33`}>
          <B>This is your last attempt for now.</B> If it doesn’t pass, you’ll get suggestions and
          can ask {fac} to review.
        </SLNote>
      ) : null}
      <SLOutcomes
        rows={[
          [`${SL_RULES.pass}%+`, 'The course is complete.', ST.success],
          [
            `<${SL_RULES.pass}%`,
            'The topics you missed are flagged. Review them, then retake with new questions.',
            ST.warning,
          ],
          [
            `${SL_RULES.finalMaxAttempts} tries`,
            `Suggestions on what to try, and a review by ${fac} if you need it.`,
            ST.danger,
          ],
        ]}
        foot="No timer. Leaving before you submit doesn’t use an attempt."
      />
    </>,
    <>
      {last ? <SLGhost label="Last result" onPress={lastResult} /> : null}
      <Cta
        label={last ? 'Start retake' : 'Start course-end assessment'}
        color={tone.solid}
        onPress={A.startFinal}
      />
    </>,
  );
};
