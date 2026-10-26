// Self-learning STEP pages for one unit — 1:1 with the prototype's stepView:
//   assess | retest | reassess → the assessment intro (facts, notes, what happens after)
//   result:<k>                 → an attempt's result (decision card, topic bars, trend, answers)
//   stuck                      → what to try instead + the college rule (advance / block / carried)
//   cleared                    → the cleared summary
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Icon } from '../Icons';
import {
  best,
  budget,
  deckItemId,
  learnItems,
  pctCol,
  questionsFor,
  slJoin,
  SL_KIND_LABEL,
  SL_RULES,
  stepIndex,
  topicPct,
  topicsHeadline,
} from '../selflearn/engine';
import type { SLAttempt, SLAttemptKind, SLStep, SLUnit, SLUnitState } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { mk, mTitle, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import {
  B,
  FullBtn,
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
import { SLFooter, SLTopBar, unitCta, type UnitNavProps } from './SLUnitView';

export const WARN: Tone = { solid: ST.warning, ink: ST.warning, soft: ST.warningSoft };

export interface StepActions {
  go: (ui: number, step?: SLStep | null) => void;
  startQuiz: (ui: number, kind: SLAttemptKind) => void;
  moveOn: (ui: number, fromFaculty?: boolean) => void;
  tryOnceMore: (ui: number) => void;
  requestReview: (ui: number | null) => void;
  facultyGrant: (ui: number) => void;
  retryCarried: (ui: number) => void;
  doSuggestion: (ui: number | null, g: SLSuggestion, topic: string) => void;
}

/** "Unit" / "Retest" / "Reass." under each trend bar. */
const kindShort = (a: SLAttempt): string =>
  a.kind === 'assess' ? 'Unit' : a.kind === 'retest' ? 'Retest' : 'Reass.';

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
}: {
  label: string;
  color: string;
  onPress: () => void;
}): JSX.Element => (
  <SLButton label={label} color={color} onPress={onPress} arrow style={{ flex: 1 }} />
);

export const StepView = (
  p: UnitNavProps & { ui: number; step: SLStep; insets: EdgeInsets; actions: StepActions },
): JSX.Element => {
  const { course: cu, state: S, tone, ui, step, insets, actions: A } = p;
  const N = cu.units.length;
  const cuu = cu.units[ui] as SLUnit;
  const u = S.units[ui] as SLUnitState;
  const fac = cu.faculty;
  const items = learnItems(cuu);
  const learned = items.filter((it) => u.learned[it.id]).length;
  const nextU = cu.units[ui + 1];
  const back = (): void => p.goUnit(ui);
  const policyLine =
    S.policy === 'block'
      ? `you stay on that unit until it’s cleared or ${fac} reviews it`
      : 'you can move on to the next unit; the one you left stays on your list as not cleared';

  const wrap = (
    kicker: string,
    title: string,
    kc: string | null,
    body: ReactNode,
    foot: ReactNode,
  ): JSX.Element => (
    <>
      <SLTopBar
        kicker={kicker}
        title={title}
        onBack={back}
        kickColor={kc ?? T.mutedSoft}
        topInset={insets.top}
      />
      <Stack>{body}</Stack>
      {foot ? <SLFooter bottomInset={insets.bottom}>{foot}</SLFooter> : null}
    </>
  );
  const toCurrent = (
    <Cta label="Go to the current step" color={tone.solid} onPress={() => A.go(ui)} />
  );

  // ══ Assessment intro ══
  if (step === 'assess' || step === 'retest' || step === 'reassess') {
    const kind = step;
    const due = (kind === 'assess' && u.next === 'assess') || u.next === kind;
    if (!due)
      return wrap(
        SL_KIND_LABEL[kind],
        cuu.name,
        null,
        <View style={slStyles.card}>
          <Text style={mTitle(17)}>
            {u.status === 'cleared' ? 'This unit is already cleared.' : 'Not open right now.'}
          </Text>
        </View>,
        toCurrent,
      );
    const nQ = questionsFor(cuu, u, kind).length;
    const attNo = u.attempts.length + 1;
    const tries = budget(u);
    const lastChance = attNo >= tries;
    const kc = kind === 'assess' ? tone : WARN;
    const titleTxt =
      kind === 'assess'
        ? 'Show what you’ve learned in this unit'
        : kind === 'retest'
          ? `A short retest on ${slJoin(u.weak)}`
          : 'New questions across the whole unit';
    const clears = `Unit ${cuu.no} is cleared${nextU ? ` and Unit ${nextU.no} opens` : ''}.`;
    const outcomes: [string, string, string][] =
      kind === 'retest'
        ? [
            [`${SL_RULES.pass}%+`, clears, ST.success],
            [`<${SL_RULES.pass}%`, 'A catch-up on these topics, then a reassessment.', ST.danger],
          ]
        : [
            [`${SL_RULES.pass}%+`, clears, ST.success],
            [
              `${SL_RULES.retestFloor}–${SL_RULES.pass - 1}%`,
              'Another assessment: a short retest on the topics you missed.',
              ST.warning,
            ],
            [
              `<${SL_RULES.retestFloor}%`,
              'A catch-up built from your weak topics, then a reassessment.',
              ST.danger,
            ],
          ];
    return wrap(
      `${SL_KIND_LABEL[kind]} · attempt ${attNo} of ${tries}`,
      `Unit ${cuu.no} · ${cuu.name}`,
      kc.ink,
      <>
        <SLIntroCard
          icon={Icon.target}
          iconTone={kc}
          title={titleTxt}
          facts={[
            ['Questions', `${nQ}`],
            ['Pass mark', `${SL_RULES.pass}%`],
            ['Attempt', `${attNo} of ${tries}`],
            ['Counts towards', 'Your path only'],
          ]}
        />
        {kind === 'assess' && learned < items.length ? (
          <SLNote bg={ST.warningSoft} bd={`${ST.warning}33`}>
            <B>
              You’ve done {learned} of {items.length} learning items.
            </B>{' '}
            If you already know this unit you can take it now; otherwise finish the content first.
          </SLNote>
        ) : null}
        {lastChance ? (
          <SLNote bg={ST.dangerSoft} bd={`${ST.danger}33`}>
            <B>This is your last attempt for now.</B> If it doesn’t clear, you’ll get suggestions on
            what to try, and {policyLine}.
          </SLNote>
        ) : null}
        <SLOutcomes
          rows={outcomes}
          foot="No timer. Leaving before you submit doesn’t use an attempt. Results count towards your path, not your grades."
        />
      </>,
      <>
        {kind === 'assess' && !u.practiced ? (
          <SLGhost label="Practise first" onPress={() => p.openStep(ui, 'practice')} />
        ) : null}
        <Cta
          label={`Start ${kind === 'assess' ? 'assessment' : kind === 'retest' ? 'retest' : 'reassessment'}`}
          color={kc.solid}
          onPress={() => A.startQuiz(ui, kind)}
        />
      </>,
    );
  }

  // ══ Result of one attempt ══
  if (step.startsWith('result:')) {
    const k = stepIndex(step);
    const a = u.attempts[k];
    if (!a)
      return wrap(
        'Result',
        cuu.name,
        null,
        null,
        <Cta label="Back to the unit" color={tone.solid} onPress={back} />,
      );
    const isLast = k === u.attempts.length - 1;
    const weak = Object.keys(a.byTopic).filter(
      (t) => (topicPct(a.byTopic[t]) ?? 0) < SL_RULES.pass,
    );
    const wtList = weak.length ? weak : Object.keys(a.byTopic);
    const wt = slJoin(wtList);
    const d = a.decision;
    const col = d === 'cleared' ? ST.success : d === 'stuck' ? ST.danger : ST.warning;
    const allClear = S.units.every((x) => x.status === 'cleared');
    const onReview = S.review.some((r) => r.unit === ui);
    const head =
      d === 'cleared'
        ? {
            kicker: `Unit ${cuu.no} · cleared`,
            title: nextU
              ? `Unit ${cuu.no} is yours. Unit ${nextU.no} is open.`
              : `Unit ${cuu.no} is yours. That was the last unit.`,
            text: `You scored ${a.pct}%, above the ${SL_RULES.pass}% mark.${onReview ? ' A topic you only just got is on your review list.' : ''}`,
          }
        : d === 'retest'
          ? {
              kicker: 'Not cleared yet · close',
              title: `Close. A short retest on ${wt} and you’re through.`,
              text: `${a.pct}% is between ${SL_RULES.retestFloor}% and ${SL_RULES.pass}%, so the next step is a shorter assessment with new questions, only on what you missed.`,
            }
          : d === 'remediation'
            ? {
                kicker: 'Not cleared yet',
                title: `Let’s rebuild ${wt} first.`,
                text: `At ${a.pct}%, another test straight away won’t help much. A catch-up built only from what you missed comes first, then a reassessment with new questions.`,
              }
            : {
                kicker: `Stuck · ${k + 1} attempts`,
                title: `${k + 1} tries in, ${topicsHeadline(wtList)} still ${wtList.length > 1 ? 'aren’t' : 'isn’t'} landing.`,
                text: `That was attempt ${k + 1} of ${budget(u)}. More of the same is unlikely to change it, so the next step is a different kind of help.`,
              };

    let next: ReactNode = null;
    let foot: ReactNode;
    if (!isLast) foot = toCurrent;
    else if (d === 'cleared') {
      next = (
        <SLRuleCard bg={ST.successSoft} bd={`${ST.success}55`}>
          <RuleTitle>
            {nextU
              ? `Next: Unit ${nextU.no} · ${nextU.name}`
              : allClear
                ? 'Every unit is cleared'
                : 'A unit you moved on from is still open'}
          </RuleTitle>
          <RuleBody>
            {nextU
              ? `${nextU.topics.map((t) => t.name).join(', ')}. Starts with the first study deck.`
              : allClear
                ? `The course-end assessment is open: ${N * 2} questions across all units.`
                : 'Clear it to open the course-end assessment.'}
          </RuleBody>
        </SLRuleCard>
      );
      foot =
        nextU && S.units[ui + 1]?.status !== 'locked' ? (
          <Cta
            label={`Start Unit ${nextU.no}`}
            color={ST.success}
            onPress={() => p.goUnit(ui + 1)}
          />
        ) : !nextU && allClear ? (
          <Cta label="Go to course-end assessment" color={ST.success} onPress={() => p.goFinal()} />
        ) : (
          <Cta label="Back to your path" color={ST.success} onPress={p.goPath} />
        );
    } else if (d === 'retest') {
      next = (
        <SLRuleCard bg={ST.warningSoft} bd={`${ST.warning}55`}>
          <RuleTitle>Another assessment: a focused retest</RuleTitle>
          <RuleBody last="chips">
            4 new questions on {slJoin(u.weak)}. Attempt {u.attempts.length + 1} of {budget(u)}.
            Skim the decks again first if you like.
          </RuleBody>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {u.weak.map((t) => {
              const id = deckItemId(cuu, t);
              return id ? (
                <SLGhost
                  key={t}
                  label={`Revisit ${t}`}
                  h={32}
                  fs={12}
                  leading={Icon.book}
                  onPress={() => p.openStep(ui, `learn:${id}`)}
                />
              ) : null;
            })}
          </View>
        </SLRuleCard>
      );
      foot = (
        <Cta label="Start retest" color={ST.warning} onPress={() => p.openStep(ui, 'retest')} />
      );
    } else if (d === 'remediation') {
      const steps = u.remediation?.steps ?? [];
      const mins = steps.reduce((s2, x) => s2 + x.mins, 0);
      next = (
        <SLRuleCard bg={ST.warningSoft} bd={`${ST.warning}55`}>
          <RuleTitle>Your catch-up is ready</RuleTitle>
          <RuleBody last="chips">
            {steps.length} steps, about {mins} minutes, built only from{' '}
            {slJoin(u.remediation?.topics ?? [])}. It ends in a reassessment with new questions.
          </RuleBody>
          {steps.map((s2, j) => (
            <View
              key={j}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 }}
            >
              <SLStepIcon state={s2.done ? 'done' : 'todo'} tone={tone} size={15} />
              <Text
                style={{ flex: 1, minWidth: 0, fontSize: 12, fontFamily: FONTS.sans, color: T.ink }}
              >
                {s2.title}
              </Text>
              <Text style={{ fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft }}>
                {s2.mins}M
              </Text>
            </View>
          ))}
        </SLRuleCard>
      );
      foot = <Cta label="Start catch-up" color={ST.warning} onPress={() => A.go(ui)} />;
    } else {
      next = (
        <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
          <RuleTitle>Let’s change the approach</RuleTitle>
          <RuleBody>
            A few things that tend to work better than another attempt, and what happens with Unit{' '}
            {cuu.no} from here.
          </RuleBody>
        </SLRuleCard>
      );
      foot = (
        <Cta
          label="See what to try next"
          color={ST.danger}
          onPress={() => p.openStep(ui, 'stuck')}
        />
      );
    }
    return wrap(
      `Attempt ${k + 1} · ${SL_KIND_LABEL[a.kind]}`,
      `Unit ${cuu.no} · ${cuu.name}`,
      col,
      <>
        <SLResultHead
          pct={a.pct}
          ring={col}
          kicker={head.kicker}
          kickIcon={d === 'stuck'}
          kickColor={col}
          title={head.title}
          text={head.text}
          sub={`${a.correct}/${a.total}`}
          tone={tone}
        />
        {next}
        <SLBars
          rows={Object.keys(a.byTopic).map((t) => [t, a.byTopic[t]!])}
          heading="How you did by topic"
        />
        {u.attempts.length > 1 ? <SLTrend atts={u.attempts} labelOf={kindShort} /> : null}
        <SLReviewAnswers
          key={step}
          a={a}
          findQ={(id) => cuu.bank.find((x) => x.id === id)}
          tone={tone}
        />
      </>,
      foot,
    );
  }

  // ══ Stuck: what to try + the college's rule ══
  if (step === 'stuck') {
    const last = u.attempts[u.attempts.length - 1];
    if (!last)
      return wrap(
        'Stuck',
        cuu.name,
        null,
        null,
        <Cta label="Back to the unit" color={tone.solid} onPress={back} />,
      );
    const block = S.policy === 'block';
    const carried = u.status === 'carried';
    const pcts = u.attempts.map((a) => a.pct);
    const lastGain =
      pcts.length > 1 ? (pcts[pcts.length - 1] ?? 0) - (pcts[pcts.length - 2] ?? 0) : 0;
    const totalGain = (pcts[pcts.length - 1] ?? 0) - (pcts[0] ?? 0);
    const seq = `${pcts.join('% → ')}%`;
    const progressLine =
      totalGain <= 0
        ? `No real progress across ${pcts.length} attempts (${seq}).`
        : lastGain <= 0
          ? `No progress in your last two attempts (${seq}).`
          : totalGain < 20
            ? `A little movement (${seq}), but not enough to clear.`
            : `You’re improving (${seq}), but not yet at ${SL_RULES.pass}%.`;
    const topics = Array.from(new Set(u.attempts.flatMap((a) => Object.keys(a.byTopic))));
    const canBonus = Object.keys(u.suggestions).length > 0 && !u.bonusUsed;
    const peerTopic = u.weak[0] ?? cuu.topics[cuu.topics.length - 1]?.name ?? cuu.name;
    const kick = carried
      ? 'Moved on · not cleared'
      : block
        ? `Blocked · ${u.attempts.length} attempts`
        : `Stuck · ${u.attempts.length} attempts`;
    const plural = u.weak.length > 1;
    return wrap(
      kick,
      `Unit ${cuu.no} · ${cuu.name}`,
      ST.danger,
      <>
        <SLResultHead
          pct={last.pct}
          ring={ST.danger}
          kicker={kick}
          kickIcon
          kickColor={ST.danger}
          title={`${topicsHeadline(u.weak)} ${plural ? 'aren’t' : 'isn’t'} landing yet`}
          text={`${progressLine} None of these attempts go on your record.`}
          sub={`try ${u.attempts.length}`}
          tone={tone}
        />
        <View style={slStyles.card}>
          <Text style={{ fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 8 }}>
            Across your attempts
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 6 }}>
            <Text style={[mk(T.mutedSoft), { flex: 1 }]}>Topic</Text>
            {u.attempts.map((_, j) => (
              <Text key={j} style={[mk(T.mutedSoft), { width: 40, textAlign: 'right' }]}>
                #{j + 1}
              </Text>
            ))}
          </View>
          {topics.map((t) => (
            <View
              key={t}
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
              {u.attempts.map((a, j) => {
                const v = a.byTopic[t];
                const pc = topicPct(v);
                return (
                  <Text
                    key={j}
                    style={{
                      width: 40,
                      textAlign: 'right',
                      fontFamily: FONTS.monoBold,
                      fontSize: 11.5,
                      color: pc == null ? T.mutedSoft : pctCol(pc),
                    }}
                  >
                    {v ? `${v[0]}/${v[1]}` : '—'}
                  </Text>
                );
              })}
            </View>
          ))}
        </View>
        <SLSuggestionCard
          sugg={suggestionList(peerTopic, u.attempts.length, fac)}
          doneMap={u.suggestions}
          bonusUsed={u.bonusUsed}
          onDo={(g) => A.doSuggestion(ui, g, peerTopic)}
          tone={tone}
        />
        {carried ? (
          <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
            <RuleTitle size={13.5}>You’ve already moved on from this unit</RuleTitle>
            <RuleBody last="buttons">
              Unit {cuu.no} stays on your path as not cleared, and the course-end assessment opens
              once it is. Each retry gives you one attempt.
            </RuleBody>
            <View style={{ gap: 8 }}>
              <FullBtn label="Retry now" color={ST.danger} onPress={() => A.retryCarried(ui)} />
              <FullBtn label="Back to your path" color={ST.danger} ghost onPress={p.goPath} />
            </View>
          </SLRuleCard>
        ) : !block ? (
          <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
            <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>Your college’s rule</Text>
            <RuleTitle size={13.5}>You can move on{nextU ? ` to Unit ${nextU.no}` : ''}</RuleTitle>
            <RuleBody last="buttons">
              Unit {cuu.no} stays on your path marked <B>not cleared</B>. {slJoin(u.weak)} go
              {plural ? '' : 'es'} on your review list, your facilitator can see where you got
              stuck, and the course-end assessment opens only once Unit {cuu.no} is cleared.
            </RuleBody>
            <View style={{ gap: 8 }}>
              <FullBtn
                label={nextU ? `Move on to Unit ${nextU.no}` : 'Close this unit for now'}
                color={ST.danger}
                leading={Icon.forward}
                onPress={() => A.moveOn(ui)}
              />
              {canBonus ? (
                <FullBtn
                  label="Try once more"
                  color={ST.danger}
                  ghost
                  onPress={() => A.tryOnceMore(ui)}
                />
              ) : !u.bonusUsed ? (
                <OrHint />
              ) : null}
            </View>
          </SLRuleCard>
        ) : (
          <SLRuleCard bg={ST.dangerSoft} bd={`${ST.danger}55`}>
            <Text style={[mk(T.mutedSoft), { marginBottom: 3 }]}>Your college’s rule</Text>
            <RuleTitle size={13.5}>
              {nextU
                ? `Unit ${nextU.no} opens once Unit ${cuu.no} is cleared`
                : `Unit ${cuu.no} has to be cleared`}
            </RuleTitle>
            <RuleBody last="buttons">
              Your college keeps you on this unit until it’s cleared or {fac} reviews it. Units
              you’ve cleared and your review list stay open meanwhile.
            </RuleBody>
            {u.request === 'pending' ? (
              <SLPendingBox
                count={u.attempts.length}
                fac={fac}
                onGrant={() => A.facultyGrant(ui)}
                onMove={() => A.moveOn(ui, true)}
                nextLabel={nextU ? `Unit ${nextU.no}` : null}
              />
            ) : (
              <View style={{ gap: 8 }}>
                {canBonus ? (
                  <FullBtn
                    label="Try once more"
                    color={ST.danger}
                    onPress={() => A.tryOnceMore(ui)}
                  />
                ) : null}
                <FullBtn
                  label={`Ask ${fac} to review`}
                  color={ST.danger}
                  ghost={canBonus}
                  onPress={() => A.requestReview(ui)}
                />
                {!canBonus && !u.bonusUsed ? <OrHint /> : null}
              </View>
            )}
          </SLRuleCard>
        )}
      </>,
      null,
    );
  }

  // ══ Cleared summary ══
  if (step === 'cleared') {
    if (u.status !== 'cleared')
      return wrap(
        'Unit',
        cuu.name,
        null,
        <View style={slStyles.card}>
          <Text style={mTitle(17)}>Not cleared yet.</Text>
        </View>,
        toCurrent,
      );
    const last = u.attempts[u.attempts.length - 1];
    const k = unitCta(p, ui);
    const n = u.attempts.length;
    return wrap(
      `Unit ${cuu.no} · cleared`,
      cuu.name,
      ST.success,
      <>
        <SLResultHead
          pct={best(u)}
          ring={ST.success}
          kicker={`Unit ${cuu.no} · cleared`}
          kickColor={ST.success}
          title={`Cleared${n > 1 ? ` on attempt ${n}` : ' first time'}`}
          text={`${items.length} learning items, ${n} attempt${n > 1 ? 's' : ''}, best score ${best(u)}%. Every deck stays open here to revise.`}
          sub="best"
          tone={tone}
        />
        {last ? (
          <SLBars
            rows={Object.keys(last.byTopic).map((t) => [t, last.byTopic[t]!])}
            heading="Where you finished"
            sub={
              S.review.some((r) => r.unit === ui)
                ? 'Topics under 60% are on your review list.'
                : null
            }
          />
        ) : null}
        {n > 1 ? <SLTrend atts={u.attempts} labelOf={kindShort} /> : null}
      </>,
      <Cta label={k.label} color={k.col} onPress={k.act} />,
    );
  }

  return wrap(
    'Self-learning',
    cuu.name,
    null,
    null,
    <Cta label="Back to the unit" color={tone.solid} onPress={back} />,
  );
};
