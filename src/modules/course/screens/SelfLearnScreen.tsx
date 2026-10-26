// Self-learning mode for one course. Port of the prototype's SelfLearnMobile: the flow is
// path → unit checklist → one full-screen player per step, with one primary action pinned
// to the bottom of every screen. Views inside the flow are local state (not stack screens),
// exactly like the prototype, so the whole path stays one route on the course stack.
//
// Views: path (PathView) → unit checklist (UnitView) → step pages (StepView: assessment intro,
// result, stuck, cleared) and the course-end pages (FinalView). Players (decks, materials,
// practice, catch-up steps, graded runs) open over them; the rules sheet and the __DEV__
// prototype controls are sheets. Every rule lives in selflearn/engine — this file only routes
// and persists.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SystemBars } from 'react-native-edge-to-edge';

import { EmptyState, Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import { Avatar, MaterialViewer } from '../components';
import { SLDeckPlayer, type SLAssistKind } from '../components/SLDeckPlayer';
import { SLMaterialPlayer } from '../components/SLMaterialPlayer';
import { SLQuizPlayer } from '../components/SLQuizPlayer';
import { mk, SLSheet } from '../components/SLAtoms';
import { facultyInitials, PathView } from '../components/SLPathView';
import { FinalView, type FinalActions } from '../components/SLFinalView';
import { StepView, type StepActions } from '../components/SLStepView';
import { SLTopBar, UnitView } from '../components/SLUnitView';
import { useUnitStudyContent } from '../hooks/useCourseOverview';
import { useSelfLearn } from '../hooks/useSelfLearn';
import {
  budget,
  defaultStep,
  doSuggestion as slDoSuggestion,
  facultyGrant as slFacultyGrant,
  finalOnceMore as slFinalOnceMore,
  moveOn as slMoveOn,
  requestReview as slRequestReview,
  tryOnceMore as slTryOnceMore,
  finalBudget,
  finalQuestions,
  isPlayerStep,
  learnItems,
  markLearned,
  markPracticed,
  questionsFor,
  remedDone,
  remedQuestions,
  retryCarried,
  setPolicy,
  SL_KIND_LABEL,
  SL_RULES,
  stepIndex,
  submitFinal,
  submitUnit,
  topicPct,
} from '../selflearn/engine';
import { scenarioState, SL_SCENARIOS } from '../selflearn/scenarios';
import type {
  SLAttemptKind,
  SLMaterialRef,
  SLPolicy,
  SLQuestion,
  SLScenarioKey,
  SLState,
  SLStep,
  SLUnit,
  SLUnitState,
} from '../selflearn/types';
import { SL_REMED_LABEL } from '../components/SLUnitView';
import { COURSE_TONES, FONTS, ORANGE, T, type Tone } from '../theme';
import type { CourseStackParamList, SubjectRef } from '../types';

type View_ = 'path' | 'unit' | 'step' | 'final';
interface Nav {
  view: View_;
  ui: number;
  step: SLStep | null;
}
/** A full-screen player over the unit page. `back` = where it returns when done. */
interface Play {
  ui: number;
  step: SLStep;
  back: 'path' | 'final' | null;
}
/** A graded run in progress — `final` is the course-end assessment. */
interface Quiz {
  ui: number;
  kind: SLAttemptKind;
}
type Answers = Record<number, number>;

export const SelfLearnScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CourseStackParamList>>();
  const { params } = useRoute<RouteProp<CourseStackParamList, 'SelfLearn'>>();
  const accountKey = params.accountIds.join(',');
  const ref = useMemo<SubjectRef>(
    () => ({ csmId: params.csmId, sectionId: params.sectionId, accountIds: params.accountIds }),
    // accountKey (not the array) so a fresh-but-equal params array doesn't rebuild the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.csmId, params.sectionId, accountKey],
  );
  const tone: Tone = COURSE_TONES[(params.toneIndex ?? 0) % COURSE_TONES.length] ?? ORANGE;
  // Card counts per unit, filled in as each unit's study content is fetched (the unit the
  // student is looking at, below) — they label the learn rows "Study deck · N cards".
  const [cardCounts, setCardCounts] = useState<Record<number, Record<string, number>>>({});
  const {
    course: cu,
    state: S,
    isPending,
    isError,
    refetch,
    apply,
  } = useSelfLearn(ref, params.name, true, cardCounts);

  const [nav, setNav] = useState<Nav>({ view: 'path', ui: 0, step: null });
  const [play, setPlay] = useState<Play | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [sheet, setSheet] = useState<'rules' | 'demo' | null>(null);
  // The stuck page's "Try a different explanation" video (placeholder player).
  const [viewer, setViewer] = useState<SLMaterialRef | Omit<SLMaterialRef, 'id'> | null>(null);

  // The unit in focus (its page, a step page, or a player over it) → fetch its study content.
  // The deck player reads the same query, so opening a deck is instant once the unit is open.
  const focusUi = play?.ui ?? (nav.view === 'unit' || nav.view === 'step' ? nav.ui : null);
  const focusUnitId = focusUi != null ? (cu?.units[focusUi]?.unitId ?? null) : null;
  const focusContent = useUnitStudyContent(ref, focusUnitId);
  useEffect(() => {
    const data = focusContent.data;
    if (focusUnitId == null || !data) return;
    const counts: Record<string, number> = {};
    data.syllabuses?.forEach((syl) => {
      counts[syl.syllabus_name] = (syl.topics ?? []).reduce(
        (a, t) => a + (t.cards?.length ?? 0),
        0,
      );
    });
    setCardCounts((prev) =>
      JSON.stringify(prev[focusUnitId]) === JSON.stringify(counts)
        ? prev
        : { ...prev, [focusUnitId]: counts },
    );
  }, [focusContent.data, focusUnitId]);

  // ── navigation inside the flow (prototype goUnit / goPath / goFinal / openStep / go) ──
  const goUnit = useCallback((ui: number) => {
    setPlay(null);
    setNav({ view: 'unit', ui, step: null });
  }, []);
  const goPath = useCallback(() => {
    setPlay(null);
    setNav({ view: 'path', ui: 0, step: null });
  }, []);
  const goFinal = useCallback(
    (step?: SLStep) => {
      setPlay(null);
      setNav({ view: 'final', ui: Math.max(0, (cu?.units.length ?? 1) - 1), step: step ?? null });
    },
    [cu],
  );
  const openStep = useCallback(
    (ui: number, step: SLStep, back?: 'path' | 'final' | null) => {
      if (!step || step === 'locked') return goUnit(ui);
      if (isPlayerStep(step)) {
        if (!back) setNav({ view: 'unit', ui, step: null });
        setPlay({ ui, step, back: back ?? null });
        return;
      }
      setPlay(null);
      setNav({ view: 'step', ui, step });
    },
    [goUnit],
  );
  const go = useCallback(
    (ui: number, step?: SLStep | null, back?: 'path' | 'final') => {
      if (!cu || !S) return;
      openStep(ui, step ?? defaultStep(cu.units[ui] as SLUnit, S.units[ui] as SLUnitState), back);
    },
    [cu, S, openStep],
  );

  // ── Status-bar icons: light over the plum path hero, dark over the white pages. Set here
  //    (like SubjectiveFlow) because the views are local state, not routes. Restores the
  //    course route's default (dark) on leave.
  // The deck player is plum too (catch-up "read" steps are decks).
  const deckOpen =
    !!play &&
    !quiz &&
    (play.step.startsWith('learn:d') ||
      (play.step.startsWith('remed:') &&
        S?.units[play.ui]?.remediation?.steps[stepIndex(play.step)]?.kind === 'read'));
  const plumTop = !quiz && ((nav.view === 'path' && !play) || deckOpen);
  useEffect(() => {
    const apply = (): void => SystemBars.setStyle({ statusBar: plumTop ? 'light' : 'dark' });
    apply();
    // The root navigator re-syncs the bar on every route change (and 'course' maps to dark),
    // which lands AFTER this effect on the push — re-apply once the transition settles.
    return navigation.addListener('transitionEnd', apply);
  }, [plumTop, navigation]);
  useEffect(() => () => SystemBars.setStyle({ statusBar: 'dark' }), []);

  // ⚠️ PLATFORM: Android-only — hardware back steps back through the flow (sheet → player →
  // step → unit → path) before leaving the screen. iOS has no hardware back, and this stack
  // disables the edge swipe (gestureEnabled: false), so iOS navigates only via the on-screen
  // back buttons, which follow the same order.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // A graded run owns back itself (it asks before leaving). This handler re-subscribes
        // when `quiz` changes, which puts it AFTER the player's — so step aside explicitly.
        if (quiz) return false;
        if (sheet) setSheet(null);
        else if (viewer) setViewer(null);
        else if (play) setPlay(null);
        else if (nav.view === 'step') goUnit(nav.ui);
        else if (nav.view === 'unit' || nav.view === 'final') goPath();
        else return false;
        return true;
      });
      return () => sub.remove();
    }, [sheet, quiz, viewer, play, nav, goUnit, goPath]),
  );

  if (isPending || isError || !cu || !S) {
    return (
      <View style={styles.root}>
        <SLTopBar
          kicker="Self-learning"
          title={params.name}
          onBack={() => navigation.goBack()}
          topInset={insets.top}
        />
        {isError ? (
          <EmptyState
            title="Couldn’t load your path"
            body="Check your connection and try again."
            actionLabel="Retry"
            onAction={refetch}
          />
        ) : (
          <Loader label="Loading your path…" color={tone.solid} labelStyle={styles.loaderLabel} />
        )}
      </View>
    );
  }

  if (cu.units.length === 0) {
    return (
      <View style={styles.root}>
        <SLTopBar
          kicker="Self-learning"
          title={params.name}
          onBack={() => navigation.goBack()}
          topInset={insets.top}
        />
        <EmptyState
          title="Nothing to learn here yet"
          body="This course has no units with study content yet. Check back once your faculty adds them."
        />
      </View>
    );
  }

  const fac = cu.faculty;
  const policyLine =
    S.policy === 'block'
      ? `you stay on that unit until it’s cleared or ${fac} reviews it`
      : 'you can move on to the next unit; the one you left stays on your list as not cleared';
  const rules: [string, string][] = [
    ['Learn', 'Study decks and materials, then a practice set. Practice isn’t marked.'],
    [`${SL_RULES.pass}%+`, 'The unit assessment clears the unit and opens the next one.'],
    [
      `${SL_RULES.retestFloor}–${SL_RULES.pass - 1}%`,
      'Another assessment: a short retest on just the topics you missed.',
    ],
    [
      `<${SL_RULES.retestFloor}%`,
      'A catch-up built from your weak topics, then a reassessment with new questions.',
    ],
    [`${SL_RULES.maxAttempts} tries`, `Still not cleared? You get suggestions, and ${policyLine}.`],
    ['End', `A course-end assessment across all units. ${SL_RULES.pass}% completes the course.`],
  ];

  const unitNav = { course: cu, state: S, tone, openStep, goUnit, goPath, goFinal };
  const reward = (msg: string): void => showToast(msg);

  // ── state transitions (prototype markLearned / markPracticed / submit / remedDone …) ──
  // Each computes the next state from the current one, persists it, then navigates off it.
  const commit = (next: SLState): SLState => {
    void apply(() => next);
    return next;
  };
  const goFrom = (n: SLState, ui: number): void =>
    openStep(ui, defaultStep(cu.units[ui] as SLUnit, n.units[ui] as SLUnitState));
  const markLearnedAt = (ui: number, itemId: string): void => {
    const back = play?.back;
    const r = markLearned(cu, S, ui, itemId);
    const n = commit(r.state);
    if (back === 'final') {
      goFinal();
      if (r.reviewed) reward(`${r.reviewed} reviewed`);
      return;
    }
    if (back === 'path') {
      setPlay(null);
      if (r.reviewed) reward(`${r.reviewed} reviewed · off your list`);
      return;
    }
    goFrom(n, ui);
  };
  const markPracticedAt = (ui: number): void => {
    const n = commit(markPracticed(S, ui));
    const u = n.units[ui] as SLUnitState;
    openStep(ui, u.attempts.length ? defaultStep(cu.units[ui] as SLUnit, u) : 'assess');
  };
  const remedDoneAt = (ui: number, k: number): void => {
    const r = remedDone(S, ui, k);
    const n = commit(r.state);
    if (r.reassessOpened) reward('Catch-up done. Reassessment is open.');
    goFrom(n, ui);
  };
  const submitAt = (
    ui: number,
    kind: Exclude<SLAttemptKind, 'final'>,
    qs: SLQuestion[],
    ans: Answers,
  ): void => {
    const r = submitUnit(S, ui, kind, qs, ans);
    commit(r.state);
    setQuiz(null);
    setPlay(null);
    setNav({ view: 'step', ui, step: `result:${r.attemptIndex}` });
    if (r.decision === 'cleared') reward(`Unit ${ui + 1} cleared! +50 XP`);
  };
  const submitFinalAt = (qs: SLQuestion[], ans: Answers): void => {
    const r = submitFinal(S, qs, ans);
    commit(r.state);
    setQuiz(null);
    goFinal(`result:${r.attemptIndex}`);
    if (r.decision === 'passed') reward('Course complete! +200 XP');
  };
  // ⚠️ MOCK: no Sastra AI / doubts / notes integration yet — the assist chips confirm only.
  const onAssist = (k: SLAssistKind): void =>
    reward(
      k === 'ai'
        ? 'Sastra AI is opening a simpler explanation'
        : k === 'doubt'
          ? `Doubt sent to ${fac}`
          : 'Note saved to this card',
    );

  // ── Players (overlays over the unit page) ──
  const playerEl = (): JSX.Element | null => {
    if (!play) return null;
    const { ui, step, back } = play;
    const cuu = cu.units[ui];
    const u = S.units[ui];
    if (!cuu || !u) return null;
    const close = (): void => setPlay(null);
    const items = learnItems(cuu);
    if (step.startsWith('learn:')) {
      const it = items.find((x) => `learn:${x.id}` === step) ?? items[0];
      if (!it) return null;
      const idx = items.indexOf(it);
      const lbl =
        back === 'final' ? 'Done · back to course-end' : back === 'path' ? 'Done reviewing' : null;
      const kicker = back
        ? `Review · Unit ${cuu.no}`
        : `Unit ${cuu.no} · learn · ${idx + 1} of ${items.length}`;
      const done = !!u.learned[it.id];
      const onDone = (): void => markLearnedAt(ui, it.id);
      if (it.kind === 'deck' && it.topic)
        return (
          <SLDeckPlayer
            key={step}
            subjectRef={ref}
            unitId={cuu.unitId}
            topic={it.topic}
            tone={tone}
            insets={insets}
            kicker={kicker}
            done={done}
            doneLabel={lbl}
            fac={fac}
            onDone={onDone}
            onClose={close}
            onAssist={onAssist}
          />
        );
      const mat = it.material;
      if (!mat) return null;
      if (mat.raw)
        return (
          <MaterialViewer
            key={step}
            material={mat.raw}
            tone={tone}
            insets={insets}
            onClose={close}
            // Prototype: a material's button always reads Mark done / Next step (no review label).
            sl={{ kicker: `${kicker} · ${mat.kind}`, done, onDone }}
          />
        );
      return (
        <SLMaterialPlayer
          key={step}
          material={mat}
          tone={tone}
          insets={insets}
          kicker={`${kicker} · ${mat.kind}`}
          done={done}
          onDone={onDone}
          onClose={close}
        />
      );
    }
    if (step === 'practice')
      return (
        <SLQuizPlayer
          key={`practice-${ui}`}
          questions={questionsFor(cuu, u, 'practice')}
          graded={false}
          tone={tone}
          insets={insets}
          kicker={`Unit ${cuu.no} · practice · not marked`}
          title="Practice set"
          doneLabel={u.attempts.length ? 'Back to the unit' : 'Continue to the assessment'}
          onDone={() => markPracticedAt(ui)}
          onClose={close}
        />
      );
    if (step.startsWith('remed:')) {
      const k = stepIndex(step);
      const steps = u.remediation?.steps ?? [];
      const st = steps[k];
      if (!st) return null;
      // Why this step: the topic's score on the attempt that sent the student to catch-up.
      const src = [...u.attempts].reverse().find((a) => a.decision === 'remediation');
      const tp = src ? topicPct(src.byTopic[st.topic]) : null;
      const why = `${st.topic}${tp != null ? ` was ${tp}% on your last check.` : '.'} This step covers only that.`;
      const kicker = `Catch-up · step ${k + 1} of ${steps.length} · ${SL_REMED_LABEL[st.kind]}`;
      const onDone = (): void => remedDoneAt(ui, k);
      if (st.kind === 'read')
        return (
          <SLDeckPlayer
            key={step}
            subjectRef={ref}
            unitId={cuu.unitId}
            topic={st.topic}
            tone={tone}
            insets={insets}
            kicker={kicker}
            note={why}
            done={st.done}
            fac={fac}
            onDone={onDone}
            onClose={close}
            onAssist={onAssist}
          />
        );
      if (st.kind === 'practice')
        return (
          <SLQuizPlayer
            key={step}
            questions={remedQuestions(cuu, st.topic)}
            graded={false}
            tone={tone}
            insets={insets}
            kicker={kicker}
            title={st.title}
            note={why}
            doneLabel={k === steps.length - 1 ? 'Finish catch-up' : 'Next step'}
            onDone={onDone}
            onClose={close}
          />
        );
      // ⚠️ MOCK: "explained another way" videos don't exist yet — placeholder player.
      return (
        <SLMaterialPlayer
          key={step}
          material={{
            title: st.title,
            kind: 'Video',
            mins: st.mins,
            by: 'Sastra AI · alternate explanation',
          }}
          tone={tone}
          insets={insets}
          kicker={kicker}
          note={why}
          done={st.done}
          onDone={onDone}
          onClose={close}
        />
      );
    }
    return null;
  };

  // ── Graded runs (assessment / retest / reassessment / course-end) ──
  const quizEl = (): JSX.Element | null => {
    if (!quiz) return null;
    if (quiz.kind === 'final')
      return (
        <SLQuizPlayer
          key={`final-${S.final.attempts.length}`}
          questions={finalQuestions(cu, S)}
          graded
          tone={tone}
          insets={insets}
          kicker={`Course-end · attempt ${S.final.attempts.length + 1} of ${finalBudget(S)}`}
          title={`${cu.name} · whole course`}
          onSubmit={submitFinalAt}
          onClose={() => setQuiz(null)}
        />
      );
    const { ui } = quiz;
    const kind = quiz.kind;
    const cuu = cu.units[ui];
    const u = S.units[ui];
    if (!cuu || !u) return null;
    return (
      <SLQuizPlayer
        key={`${kind}-${ui}-${u.attempts.length}`}
        questions={questionsFor(cuu, u, kind)}
        graded
        tone={tone}
        insets={insets}
        kicker={`${SL_KIND_LABEL[kind]} · attempt ${u.attempts.length + 1} of ${budget(u)}`}
        title={kind === 'retest' ? `Retest · ${u.weak.join(', ')}` : `Unit ${cuu.no} · ${cuu.name}`}
        onSubmit={(qs, ans) => submitAt(ui, kind, qs, ans)}
        onClose={() => setQuiz(null)}
      />
    );
  };
  const setScenario = (k: SLScenarioKey): void => {
    void apply(() => scenarioState(cu, k, S.policy));
    goPath();
    setSheet(null);
  };
  const changePolicy = (pol: SLPolicy): void => {
    void apply((s) => setPolicy(s, pol));
  };

  // ── stuck / review / course-end transitions (prototype tryOnceMore, moveOn, …) ──
  const stepActions: StepActions = {
    go: (ui, step) => go(ui, step),
    startQuiz: (ui, kind) => setQuiz({ ui, kind }),
    doSuggestion: (ui, g, topic) => {
      // ⚠️ MOCK: suggestions are acknowledged locally; "Watch" opens the placeholder video.
      if (g.open)
        setViewer({
          title: `${topic} — another way to see it`,
          kind: 'Video',
          mins: 9,
          by: 'Sastra AI',
        });
      commit(slDoSuggestion(S, ui, g.k));
      reward(g.msg);
    },
    tryOnceMore: (ui) => {
      commit(slTryOnceMore(S, ui));
      openStep(ui, 'reassess');
      reward('One more attempt unlocked');
    },
    moveOn: (ui, fromFaculty) => {
      commit(slMoveOn(S, ui, fromFaculty));
      if (ui + 1 < cu.units.length) {
        goUnit(ui + 1);
        reward(`Unit ${ui + 2} is open`);
      } else goPath();
    },
    requestReview: (ui) => {
      commit(slRequestReview(S, ui));
      reward(`Review request sent to ${fac}`);
    },
    facultyGrant: (ui) => {
      commit(slFacultyGrant(S, ui));
      openStep(ui, 'reassess');
      reward(`${fac} gave you one more attempt`);
    },
    retryCarried: (ui) => {
      commit(retryCarried(S, ui));
      openStep(ui, 'reassess');
    },
  };
  const finalActions: FinalActions = {
    goPath,
    goUnit,
    goFinal,
    reviewDeck: (ui, itemId) => openStep(ui, `learn:${itemId}`, 'final'),
    startFinal: () => setQuiz({ ui: cu.units.length - 1, kind: 'final' }),
    finalOnceMore: (fromFaculty) => {
      commit(slFinalOnceMore(S, fromFaculty));
      goFinal();
      reward(fromFaculty ? `${fac} gave you one more attempt` : 'One more attempt unlocked');
    },
    requestReview: () => stepActions.requestReview(null),
    doSuggestion: (g, topic) => stepActions.doSuggestion(null, g, topic),
    onExit: () => navigation.goBack(),
  };

  return (
    <View style={styles.root}>
      {nav.view === 'path' ? (
        <PathView
          course={cu}
          state={S}
          tone={tone}
          code={params.code}
          insets={insets}
          onExit={() => navigation.goBack()}
          go={go}
          openStep={openStep}
          goUnit={goUnit}
          goFinal={goFinal}
          retryCarried={stepActions.retryCarried}
          onRules={() => setSheet('rules')}
          onAsk={() => showToast('Sastra AI is ready — ask anything about this course')}
          onDemo={__DEV__ ? () => setSheet('demo') : undefined}
        />
      ) : nav.view === 'unit' ? (
        <UnitView {...unitNav} ui={nav.ui} insets={insets} />
      ) : nav.view === 'step' && nav.step ? (
        <StepView {...unitNav} ui={nav.ui} step={nav.step} insets={insets} actions={stepActions} />
      ) : (
        <FinalView
          course={cu}
          state={S}
          tone={tone}
          insets={insets}
          step={nav.step}
          actions={finalActions}
        />
      )}

      {playerEl()}
      {quizEl()}
      {viewer ? (
        <SLMaterialPlayer
          material={viewer}
          tone={tone}
          insets={insets}
          kicker="Suggested · Sastra AI"
          done={false}
          doneLabel="Done"
          onDone={() => setViewer(null)}
          onClose={() => setViewer(null)}
        />
      ) : null}

      {sheet === 'rules' ? (
        <SLSheet
          title="How self-learning works"
          sub="Set by your college"
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
        >
          {rules.map(([kk, v]) => (
            <View key={kk} style={styles.ruleRow}>
              <Text style={styles.ruleKey}>{kk}</Text>
              <Text style={styles.ruleText}>{v}</Text>
            </View>
          ))}
          <View style={styles.facRow}>
            <Avatar initials={facultyInitials(fac)} size={32} />
            <View>
              <Text style={styles.facName}>{fac}</Text>
              <Text style={styles.facRole}>Facilitator · doubts and reviews</Text>
            </View>
          </View>
        </SLSheet>
      ) : null}

      {__DEV__ && sheet === 'demo' ? (
        <SLSheet
          title="Prototype controls"
          sub="Jump to a state or switch the college rule"
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
        >
          <Text style={[mk(T.muted), styles.demoHead]}>Jump to a state</Text>
          {SL_SCENARIOS.map((s) => {
            const on = S.scenario === s.k;
            return (
              <Touchable
                key={s.k}
                accessibilityLabel={s.label}
                onPress={() => setScenario(s.k)}
                style={[
                  styles.demoOpt,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.soft : T.surface,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.demoLabel}>{s.label}</Text>
                  <Text style={styles.demoSub}>{s.sub}</Text>
                </View>
                {on ? <Icon.check size={14} color={tone.solid} /> : null}
              </Touchable>
            );
          })}
          <Text style={[mk(T.muted), styles.demoHead, { marginTop: 12 }]}>
            When a unit won’t clear after {SL_RULES.maxAttempts} tries
          </Text>
          {(
            [
              ['advance', 'Move on with suggestions', 'Unit stays “not cleared”; next unit opens'],
              ['block', 'Stay until cleared', 'Next unit waits for a pass or a facilitator review'],
            ] as const
          ).map(([k, l, d]) => {
            const on = S.policy === k;
            return (
              <Touchable
                key={k}
                accessibilityLabel={l}
                onPress={() => changePolicy(k)}
                style={[
                  styles.demoOpt,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.soft : T.surface,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.demoLabel}>{l}</Text>
                  <Text style={styles.demoSub}>{d}</Text>
                </View>
                {on ? <Icon.check size={14} color={tone.solid} /> : null}
              </Touchable>
            );
          })}
        </SLSheet>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  loaderLabel: { fontFamily: FONTS.serif, color: T.muted },
  // rules sheet rows (padding 10/0, key column 60, bottom hairline)
  ruleRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  ruleKey: { width: 60, fontFamily: FONTS.monoBold, fontSize: 11, color: T.ink },
  ruleText: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sans, color: T.muted, lineHeight: 19 },
  facRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: T.surfaceAlt,
  },
  facName: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  facRole: { fontSize: 11, fontFamily: FONTS.sans, color: T.mutedSoft },
  // __DEV__ prototype controls
  demoHead: { marginTop: 10, marginBottom: 4 },
  demoOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 11,
    marginBottom: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  demoLabel: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  demoSub: { fontSize: 11, fontFamily: FONTS.sans, color: T.mutedSoft },
});
