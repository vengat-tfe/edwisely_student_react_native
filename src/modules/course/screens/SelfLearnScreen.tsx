// Self-learning mode for one course. Port of the prototype's SelfLearnMobile, driven by the
// Personalized Learning API (GET /pl/getPath and friends — MOBILE_HANDOFF_self_learning.md):
// path → module checklist → step pages (assessment intro, result, stuck, cleared) and the
// course-end pages; players (decks, readings/files, objective attempts) open over them.
// Views are local state (not stack screens), exactly like the prototype, so the whole flow stays
// one route on the course stack. The backend makes every decision; this file only routes.
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SystemBars } from 'react-native-edge-to-edge';

import { EmptyState, Loader } from '@core/components';
import { showAlert, showConfirm, showToast, withLoader } from '@core/utils';

import { SLDeckPlayer } from '../components/SLDeckPlayer';
import { SLMaterialPlayer } from '../components/SLMaterialPlayer';
import { SLCaseStudyPlayer } from '../components/SLCaseStudyPlayer';
import { SLCodingPlayer } from '../components/SLCodingPlayer';
import { SLCuriosityPlayer } from '../components/SLCuriosityPlayer';
import { SLQuizPlayer } from '../components/SLQuizPlayer';
import { SLVideoPlayer } from '../components/SLVideoPlayer';
import { SLWrittenPlayer } from '../components/SLWrittenPlayer';
import { SLSheet } from '../components/SLAtoms';
import { PathView } from '../components/SLPathView';
import { FinalView, type FinalActions } from '../components/SLFinalView';
import { StepView, type StepActions } from '../components/SLStepView';
import { defaultStepOf, SLTopBar, UnitView, type SLStepRef } from '../components/SLUnitView';
import { selfLearnKeys, useSelfLearnPath, useSLFlowActions } from '../hooks/useSelfLearn';
import { courseKeys } from '../hooks/useCourseOverview';
import {
  blocksByRole,
  catchupStepOf,
  courseEndPartId,
  facOf,
  findBlock,
  isGraded,
  kindLabel,
  moduleLabel,
  nextAfterContent,
  policyLine,
  ROLE_LABEL,
  roleOf,
  rulesOf,
  slJoin,
  triesUsed,
  unitParts,
  unitRulesOf,
} from '../selflearn/flow';
import type { SLFlaggedTopic, SLPath, SLReviewItem } from '../selflearn/types';
import { slErrorMessage } from '../services/selfLearnApi';
import { COURSE_TONES, FONTS, ORANGE, T, type Tone } from '../theme';
import type { CourseStackParamList } from '../types';

type Nav =
  | { view: 'path' }
  | { view: 'unit'; partId: number }
  | { view: 'step'; partId: number; step: SLStepRef }
  | { view: 'final'; attemptId: number | null };

/** A deck opened from the review list / course-end flagged topics ticks the topic when done. */
interface Review {
  partId: number;
  topicId: number;
  from: 'path' | 'final';
}
type Play =
  | {
      kind: 'content';
      partId: number;
      blockId: number;
      review?: Review;
      /** Opened from a result: closing / finishing goes back there (ISS_058). */
      back?: Nav;
    }
  | { kind: 'attempt'; partId: number; blockId: number };

export const SelfLearnScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CourseStackParamList>>();
  const { params } = useRoute<RouteProp<CourseStackParamList, 'SelfLearn'>>();
  const csmId = params.csmId;
  const tone: Tone = COURSE_TONES[(params.toneIndex ?? 0) % COURSE_TONES.length] ?? ORANGE;
  const pathQ = useSelfLearnPath(csmId);
  const path = pathQ.data ?? null;
  const flow = useSLFlowActions(csmId);

  const [nav, setNav] = useState<Nav>({ view: 'path' });
  const [play, setPlay] = useState<Play | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  // ── navigation inside the flow ──
  const goPath = useCallback(() => {
    setPlay(null);
    setNav({ view: 'path' });
  }, []);
  const goFinal = useCallback((attemptId?: number | null) => {
    setPlay(null);
    setNav({ view: 'final', attemptId: attemptId ?? null });
  }, []);
  const goPart = useCallback(
    (partId: number) => {
      setPlay(null);
      if (path && courseEndPartId(path) === partId) setNav({ view: 'final', attemptId: null });
      else setNav({ view: 'unit', partId });
    },
    [path],
  );

  /** Open a step of a module; null = its default step. Content opens its player over the
   *  module page; everything else is a step page. */
  const openStepIn = useCallback((p: SLPath, partId: number, step: SLStepRef | null) => {
    if (courseEndPartId(p) === partId) {
      setPlay(null);
      setNav({ view: 'final', attemptId: step?.kind === 'result' ? step.attemptId : null });
      return;
    }
    const part = p.parts.find((x) => x.id === partId);
    if (!part) return;
    const s = step ?? defaultStepOf(part);
    if (s.kind === 'block') {
      const b = part.blocks.find((x) => x.id === s.blockId);
      if (b && b.block_kind === 'content' && b.state !== 'locked') {
        setNav((n) => (n.view === 'unit' && n.partId === partId ? n : { view: 'unit', partId }));
        setPlay({ kind: 'content', partId, blockId: b.id });
        return;
      }
    }
    setPlay(null);
    setNav({ view: 'step', partId, step: s });
  }, []);
  const openStep = useCallback(
    (partId: number, step: SLStepRef | null) => {
      if (path) openStepIn(path, partId, step);
    },
    [path, openStepIn],
  );

  // Status-bar icons: light over the plum path hero and deck player, dark over the white pages.
  const deckOpen =
    play?.kind === 'content' &&
    !!path &&
    findBlock(path, play.blockId)?.block.block_type === 'concept_deck';
  const plumTop = (nav.view === 'path' && !play) || deckOpen;
  useEffect(() => {
    const apply = (): void => SystemBars.setStyle({ statusBar: plumTop ? 'light' : 'dark' });
    apply();
    return navigation.addListener('transitionEnd', apply);
  }, [plumTop, navigation]);
  useEffect(() => () => SystemBars.setStyle({ statusBar: 'dark' }), []);
  // Leaving self-learning invalidates the course page's summary so it refetches (§5 caching), and
  // the Study tab's deck read state — Learn deck reads are shared with it both ways (§20 #12).
  const qc = useQueryClient();
  useEffect(
    () => () => {
      void qc.invalidateQueries({ queryKey: selfLearnKeys.summary(csmId) });
      void qc.invalidateQueries({ queryKey: [...courseKeys.all, 'study', csmId] });
      void qc.invalidateQueries({ queryKey: [...courseKeys.all, 'unit', csmId] });
      void qc.invalidateQueries({ queryKey: [...courseKeys.all, 'deck'] });
    },
    [qc, csmId],
  );

  // ⚠️ PLATFORM: Android-only — hardware back steps back through the flow (sheet → player →
  // step → module → path) before leaving the screen. iOS has no hardware back and this stack
  // disables the edge swipe, so iOS uses the on-screen back buttons, which follow the same order.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (play?.kind === 'attempt') return false; // the player owns back (it asks first)
        if (rulesOpen) setRulesOpen(false);
        else if (play) setPlay(null);
        else if (nav.view === 'step' && nav.step.kind === 'result' && nav.step.from === 'stuck')
          setNav({ view: 'step', partId: nav.partId, step: { kind: 'stuck' } });
        else if (nav.view === 'step') setNav({ view: 'unit', partId: nav.partId });
        else if (nav.view === 'final' && nav.attemptId) setNav({ view: 'final', attemptId: null });
        else if (nav.view === 'unit' || nav.view === 'final') goPath();
        else return false;
        return true;
      });
      return () => sub.remove();
    }, [rulesOpen, play, nav, goPath]),
  );

  const exit = (): void => navigation.goBack();

  const shell = (body: JSX.Element): JSX.Element => (
    <View style={styles.root}>
      <SLTopBar
        kicker="Self-learning mode"
        title={params.name}
        onBack={exit}
        topInset={insets.top}
      />
      {body}
    </View>
  );

  if (pathQ.isPending)
    return shell(
      <Loader label="Loading your path…" color={tone.solid} labelStyle={styles.loaderLabel} />,
    );
  if (pathQ.isError && !path)
    return shell(
      <EmptyState
        title="Couldn’t load your path"
        body={slErrorMessage(pathQ.error, 'Check your connection and try again.')}
        actionLabel="Try again"
        onAction={() => void pathQ.refetch()}
      />,
    );
  if (!path || path.parts.length === 0)
    return shell(
      <EmptyState
        title="No self-learning path for this course yet"
        body="When your faculty publishes a self-learning path for this course, its modules, study material and assessments will show up here."
        actionLabel="Back to the course"
        onAction={exit}
      />,
    );
  if (!path.flow)
    return shell(
      <EmptyState
        title="Open this path on the web"
        body="This course’s self-learning path isn’t available in the app yet. You can take it in the web app."
        actionLabel="Back to the course"
        onAction={exit}
      />,
    );

  const rules = rulesOf(path);
  const fac = facOf(rules);

  // ── after a step finishes ──
  const refresh = async (): Promise<SLPath | null> => (await flow.refreshPath()) ?? path;

  const onContentDone = async (
    p: Extract<Play, { kind: 'content' }>,
    wasDone: boolean,
  ): Promise<void> => {
    if (p.back) {
      const back = p.back;
      setPlay(null);
      void refresh();
      setNav(back);
      return;
    }
    if (p.review) {
      const rv = p.review;
      try {
        await withLoader('Saving…', () =>
          flow.reviewDone.mutateAsync({ partId: rv.partId, topicId: rv.topicId }),
        );
        showToast('Reviewed · off your list');
      } catch (e) {
        showAlert(slErrorMessage(e));
      }
      if (rv.from === 'final') goFinal();
      else goPath();
      return;
    }
    const fresh = await refresh();
    const part = fresh?.parts.find((x) => x.id === p.partId);
    if (!fresh || !part) return goPath();
    const next = nextAfterContent(part, p.blockId, wasDone);
    if (next) openStepIn(fresh, part.id, { kind: 'block', blockId: next.id });
    else openStepIn(fresh, part.id, null);
  };

  const onSubmitted = (p: Extract<Play, { kind: 'attempt' }>, attemptId: number): void => {
    setPlay(null);
    void refresh();
    if (courseEndPartId(path) === p.partId) setNav({ view: 'final', attemptId });
    else setNav({ view: 'step', partId: p.partId, step: { kind: 'result', attemptId } });
  };

  const actions: StepActions = {
    startAttempt: (partId, blockId) => setPlay({ kind: 'attempt', partId, blockId }),
    moveOn: (partId) => {
      const units = unitParts(path);
      const i = units.findIndex((u) => u.id === partId);
      const part = units[i];
      const nextU = units[i + 1];
      if (!part) return;
      const weak = (part.flow?.weak_topics ?? []).map((t) => t.name);
      const topics = weak.length ? slJoin(weak) : 'These topics';
      const hasCe = courseEndPartId(path) != null;
      showConfirm({
        title: nextU ? `Move on to Module ${nextU.unit_no}?` : 'Close this module for now?',
        message: `Module ${part.unit_no} stays on your path marked not cleared after ${part.flow?.attempts_used ?? 0} attempts. ${topics} go${weak.length === 1 ? 'es' : ''} on your review list${hasCe ? `, and the course-end assessment opens only once Module ${part.unit_no} is cleared` : ''}.`,
        confirmText: 'Move on',
        cancelText: 'Stay on this module',
        onConfirm: () => {
          void withLoader('Moving on…', () => flow.moveOn.mutateAsync(partId))
            .then((fresh) => {
              const nx = unitParts(fresh).find((u) => u.id === nextU?.id);
              if (nx) {
                setPlay(null);
                setNav({ view: 'unit', partId: nx.id });
                showToast(`Module ${nx.unit_no} is open`);
              } else goPath();
            })
            .catch((e) => showAlert(slErrorMessage(e)));
        },
      });
    },
    requestReview: (partId) => {
      void withLoader('Sending…', () => flow.requestReview.mutateAsync({ partId }))
        .then(() => showToast(`Review request sent to ${fac}`))
        .catch((e) => showAlert(slErrorMessage(e)));
    },
    refresh: () => void refresh(),
    openDeck: (blockId) => {
      const f = findBlock(path, blockId);
      if (f) setPlay({ kind: 'content', partId: f.part.id, blockId, back: nav });
    },
  };

  const finalActions: FinalActions = {
    ...actions,
    goPath,
    goPart,
    goFinal,
    navOpen: openStep,
    onExit: exit,
    reviewTopic: (f: SLFlaggedTopic) => {
      if (f.deck_block_id)
        setPlay({
          kind: 'content',
          partId: f.part_id,
          blockId: f.deck_block_id,
          review: {
            partId: courseEndPartId(path) ?? f.part_id,
            topicId: f.topic_id,
            from: 'final',
          },
        });
    },
    markTopic: (f: SLFlaggedTopic) => {
      void withLoader('Saving…', () =>
        flow.reviewDone.mutateAsync({
          partId: courseEndPartId(path) ?? f.part_id,
          topicId: f.topic_id,
        }),
      ).catch((e) => showAlert(slErrorMessage(e)));
    },
  };

  const openReview = (r: SLReviewItem): void => {
    if (r.deck_block_id)
      setPlay({
        kind: 'content',
        partId: r.part_id,
        blockId: r.deck_block_id,
        review: { partId: r.part_id, topicId: r.topic_id, from: 'path' },
      });
  };
  const markReviewed = (r: SLReviewItem): void => {
    void withLoader('Saving…', () =>
      flow.reviewDone.mutateAsync({ partId: r.part_id, topicId: r.topic_id }),
    )
      .then(() => showToast('Reviewed · off your list'))
      .catch((e) => showAlert(slErrorMessage(e)));
  };

  // ── Players (overlays) ──
  const playerEl = (): JSX.Element | null => {
    if (!play) return null;
    const found = findBlock(path, play.blockId);
    if (!found) return null;
    const { part, block } = found;
    const close = (): void => {
      setPlay(null);
      if (play.kind === 'content' && play.back) setNav(play.back);
      void refresh();
    };
    if (play.kind === 'content') {
      const role = roleOf(block);
      // "Step k of n" within this round, the same count the module page shows (ISS_017).
      const step = catchupStepOf(part, block.id);
      const catchup = blocksByRole(part, 'catchup');
      const isDeck = block.block_type === 'concept_deck';
      const kicker = play.review
        ? 'Review · study deck'
        : role === 'catchup'
          ? `Catch-up · step ${step?.k ?? catchup.findIndex((b) => b.id === block.id) + 1} of ${step?.n ?? catchup.length} · ${kindLabel(block)}`
          : isDeck
            ? `Learn · study deck${block.content?.card_count ? ` · ${block.content.card_count} cards` : ''}`
            : `Learn · ${kindLabel(block)}`;
      const focus = (part.flow?.catchup_topics ?? part.flow?.weak_topics ?? []).map((t) => t.name);
      const note =
        role === 'catchup' && focus.length
          ? `Focus on what you missed: ${slJoin(focus)}. A reassessment with new questions follows.`
          : null;
      const doneLabel = play.review
        ? play.review.from === 'final'
          ? 'Done · back to the course-end assessment'
          : 'Done reviewing'
        : null;
      const Player = isDeck ? SLDeckPlayer : SLMaterialPlayer;
      return (
        <Player
          key={block.id}
          blockId={block.id}
          title={block.title}
          tone={tone}
          insets={insets}
          kicker={kicker}
          note={note}
          doneLabel={doneLabel}
          onDone={(wasDone) => void onContentDone(play, wasDone)}
          onClose={close}
        />
      );
    }
    const graded = isGraded(block);
    const role = roleOf(block);
    const ce = courseEndPartId(path) === part.id;
    const ur = unitRulesOf(path, part);
    const budget = ce ? (path.flow?.course_end?.budget ?? rules.course_end_budget) : ur.budget;
    const used = ce ? (path.flow?.course_end?.attempts_used ?? 0) : triesUsed(part);
    const stepOf = role === 'catchup' ? catchupStepOf(part, block.id) : null;
    const kicker = graded
      ? `${ROLE_LABEL[role] ?? 'Assessment'} · attempt ${Math.min(used + 1, budget)} of ${budget}`
      : role === 'catchup'
        ? `Catch-up · practice${stepOf ? ` · step ${stepOf.k} of ${stepOf.n}` : ' · not marked'}`
        : 'Practice · not marked';
    const playerTitle = ce ? 'Course-end assessment' : moduleLabel(part);
    const skipped = (): void => {
      // `no_questions`: the practice already counts as done → its module's next step.
      setPlay(null);
      void refresh().then((fresh) => {
        if (fresh) openStepIn(fresh, play.partId, null);
      });
    };
    if (block.block_type === 'objective')
      return (
        <SLQuizPlayer
          key={`${block.id}`}
          blockId={block.id}
          graded={graded}
          tone={tone}
          insets={insets}
          kicker={kicker}
          title={playerTitle}
          // No "Focus on what you missed" box inside the practice — the web shows it on the
          // catch-up decks only (ISS_060); the practice's card and intro name its topics.
          onSubmitted={(id) => onSubmitted(play, id)}
          onClose={close}
          onSkipped={skipped}
        />
      );
    const Player =
      block.block_type === 'coding'
        ? SLCodingPlayer
        : block.block_type === 'curiosity'
          ? SLCuriosityPlayer
          : block.block_type === 'subjective'
            ? SLWrittenPlayer
            : block.block_type === 'case_study'
              ? SLCaseStudyPlayer
              : SLVideoPlayer;
    return (
      <Player
        key={`${block.id}`}
        blockId={block.id}
        graded={graded}
        tone={tone}
        insets={insets}
        kicker={kicker}
        title={playerTitle}
        onSubmitted={(id) => onSubmitted(play, id)}
        onClose={close}
        onSkipped={skipped}
      />
    );
  };

  const unitNav = { path, tone, openStep, goPart, goPath, goFinal: () => goFinal() };
  const ruleRows: [string, string][] = [
    ['Learn', 'Study decks and materials, then a practice set. Practice isn’t marked.'],
    [`${rules.pass_pct}%+`, 'The module assessment clears the module and opens the next one.'],
    [
      `${rules.retest_floor}–${rules.pass_pct - 1}%`,
      'Another assessment: a short retest on just the topics you missed.',
    ],
    [
      `<${rules.retest_floor}%`,
      'A catch-up built from your weak topics, then a reassessment with new questions.',
    ],
    [`${rules.unit_budget} tries`, `Still not cleared? No more attempts: ${policyLine(rules)}.`],
    ...(courseEndPartId(path) != null
      ? ([
          [
            'End',
            `A course-end assessment across all modules. ${rules.pass_pct}% completes the course.`,
          ],
        ] as [string, string][])
      : []),
  ];

  return (
    <View style={styles.root}>
      {nav.view === 'path' ? (
        <PathView
          path={path}
          courseName={params.name}
          tone={tone}
          code={params.code}
          insets={insets}
          onExit={exit}
          goPart={goPart}
          openStep={(partId, blockId) =>
            openStep(partId, blockId ? { kind: 'block', blockId } : null)
          }
          goFinal={() => goFinal()}
          openReview={openReview}
          markReviewed={markReviewed}
          onRules={() => setRulesOpen(true)}
        />
      ) : nav.view === 'unit' ? (
        <UnitView {...unitNav} partId={nav.partId} insets={insets} />
      ) : nav.view === 'step' ? (
        <StepView
          {...unitNav}
          partId={nav.partId}
          step={nav.step}
          insets={insets}
          actions={actions}
        />
      ) : (
        <FinalView
          path={path}
          courseName={params.name}
          tone={tone}
          insets={insets}
          attemptId={nav.attemptId}
          actions={finalActions}
        />
      )}

      {playerEl()}

      {rulesOpen ? (
        <SLSheet
          title="How self-learning works"
          sub="Set by your college"
          onClose={() => setRulesOpen(false)}
          bottomInset={insets.bottom}
        >
          {ruleRows.map(([kk, v]) => (
            <View key={kk} style={styles.ruleRow}>
              <Text style={styles.ruleKey}>{kk}</Text>
              <Text style={styles.ruleText}>{v}</Text>
            </View>
          ))}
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
});
