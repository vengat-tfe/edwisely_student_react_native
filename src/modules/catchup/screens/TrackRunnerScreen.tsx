// Catch-up track runner — API-driven step timeline (GET /getTrack). Keeps the
// prototype TrackRunner UI (vertical timeline + in-screen step-detail overlay +
// celebration); the flow matches the web app exactly:
//   read       → resources pager (concept cards/simulations in a WebView, ai_note
//                inline) → "Mark as read" → POST /markStep
//   practice   → MiniQuiz (per-question reveal via is_answer) → POST /submitPractice
//   checkpoint → MiniQuiz → POST /submitCheckpoint (baseline first, recheck last)
//   all done   → "Finish & log outcome" → POST /completeTrack → Celebration (lift)
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { ApiError, isOfflineError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { storage } from '@core/storage';
import { hideLoader, showAlert, showLoader, showToast } from '@core/utils';

import { Celebration } from '../Celebration';
import { ListenBar, tcsIdOf } from '../components/ListenBar';
import { MiniQuiz, type QuizItem, type SavedAnswer } from '../components/MiniQuiz';
import { NotesPanel } from '../components/NotesPanel';
import { PrimaryButton, Ring } from '../components';
import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import { catchupKeys, useNotes, useTrack } from '../hooks/useCatchup';
import { C, FONTS, ST, T, TRACK_STEP_KINDS, inkOn } from '../theme';
import type { CheckpointSummary, CompleteResult, RunnerStep, StepProgress } from '../apiTypes';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;
type Rt = RouteProp<CatchupStackParamList, 'TrackRunner'>;

// A dropped/flapping connection surfaces as one of these kinds (no HTTP response).
const CONN_KINDS = new Set<string>(['offline', 'network', 'timeout']);

// Read-step resources (res.url) are hosted "new_css_cards" pages — a fixed template
// (confirmed against the real card HTML): `body` carries the purple page-gradient +
// 40px/20px padding + min-height:100vh + flex-centering (the unwanted "card floating on
// a page" chrome), and `.container` is the actual white card, given rounded corners + a
// drop shadow + a 750px max-width (all sensible on a full browser page, but exactly what
// makes it read as a smaller inset card rather than the full-width native look the
// web/faculty course page uses). `.card-header`'s OWN purple gradient is a separate,
// intentional title bar — untouched. min-height:100vh is dropped too so the page sizes to
// its actual content instead of always padding out to a full screen's worth of height.
// Extra top padding so the body text has breathing room below the purple header bar
// instead of sitting right against it.
const STRIP_PAGE_BG_CSS =
  'body{background:transparent !important;padding:0 !important;min-height:0 !important;}' +
  '.container{border-radius:0 !important;box-shadow:none !important;' +
  'max-width:100% !important;width:100% !important;}' +
  '.card-content{padding-top:24px !important;}';
// Primary fix: fetched, patched into the HTML, and loaded as `source.html` — the same
// mechanism the course module's deck cards use (append-after-load ordering wins on
// specificity), which is proven to actually take effect, unlike a post-load
// `injectedJavaScript` pass (tried first; kept below only as a defensive fallback).
const STRIP_PAGE_BG_TAG = `<style>${STRIP_PAGE_BG_CSS}</style>`;
// Fallback for when the fetch-and-patch above fails and the WebView falls back to loading
// `res.url` directly — better than nothing, even though it wasn't reliable on its own.
const STRIP_PAGE_BG_JS = `
  (function () {
    var s = document.createElement('style');
    s.innerHTML = ${JSON.stringify(STRIP_PAGE_BG_CSS)};
    document.head.appendChild(s);
  })();
  true;
`;
const isConnErr = (e: unknown): boolean => e instanceof ApiError && CONN_KINDS.has(e.kind);

// Round-2 §3 — a submit on a faculty track whose due date has passed comes back 403
// (submitAnswer / submitPractice / submitCheckpoint). Flip the runner to view-only.
const isForbidden = (e: unknown): boolean => e instanceof ApiError && e.kind === 'forbidden';

/** Server error message (carried in ApiError.details for in-body errors). */
const errText = (e: unknown): string => {
  // A network flap has no server `details`, so the old path fell through to the
  // generic "Something went wrong" — and did so on every retry, which read as the
  // app spamming errors during a reconnect (QA BUG_009). Give it one clear message.
  if (isConnErr(e)) return 'Connection lost — check your internet and try again.';
  const d = (e as { details?: unknown })?.details;
  return typeof d === 'string' && d ? d : 'Something went wrong — please try again';
};

// Throttle connectivity alerts so a burst of failures during a reconnect doesn't
// re-pop the same popup over and over (QA BUG_009). Non-connectivity errors always show.
let lastConnAlertAt = 0;
const alertError = (e: unknown): void => {
  if (isOfflineError(e)) return; // the global offline alert already fired
  if (isConnErr(e)) {
    const now = Date.now();
    if (now - lastConnAlertAt < 4000) return;
    lastConnAlertAt = now;
  }
  showAlert(errText(e));
};

/**
 * Some question texts arrive as HTML (<p>…</p>, assertion/reason pairs, even
 * <table> matchings — seen live on staging). RN <Text> can't render markup, so
 * flatten it: cell gaps → " — ", row/paragraph breaks → newlines, tags stripped.
 */
const htmlToText = (s: string): string =>
  s
    .replace(/<\/(td|th)>\s*<(td|th)[^>]*>/gi, ' — ')
    .replace(/<\/(tr|p|div|li|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const READ_META = TRACK_STEP_KINDS.read!;

// ── Local per-question answer cache (BUG_010/011) ────────────────────
// submitAnswer locks each answer server-side the moment it's given, but getTrack
// doesn't echo the pick back until the whole step is finalized. So on a mid-step
// re-entry the questions would render blank (restart at Q1) and re-submitting a
// locked ref returns a 409 ("already answered"). We mirror each committed answer
// to MMKV keyed by track+step+ref so a re-entry resumes exactly where it left off.
const answersKey = (trackId: number, stepId: number): string =>
  `catchup.answers.${trackId}.${stepId}`;
const loadSavedAnswers = (trackId: number, stepId: number): Record<number, SavedAnswer> =>
  storage.getObject<Record<number, SavedAnswer>>(answersKey(trackId, stepId)) ?? {};
const persistAnswer = (
  trackId: number,
  stepId: number,
  refId: number,
  answer: SavedAnswer,
): void => {
  const cur = loadSavedAnswers(trackId, stepId);
  cur[refId] = answer;
  storage.setObject(answersKey(trackId, stepId), cur);
};
const clearSavedAnswers = (trackId: number, stepId: number): void =>
  storage.remove(answersKey(trackId, stepId));

// SC-030 (reopened): resume from the next checkpoint on a LATER re-entry. Which steps are
// "done" is otherwise driven ENTIRELY by getTrack's `step.state==='done'`; if the backend
// doesn't persist/return that for a finalized checkpoint, `firstOpenIdx` snaps back to 0 and
// the track reads as "restarted from the beginning". Mirror finalized step IDs to MMKV (like
// the per-question answer cache above) and fold them into `isDone`, so completion survives a
// cold re-entry regardless of the server `state`. Cleared when the whole track completes.
const doneStepsKey = (trackId: number): string => `catchup.doneSteps.${trackId}`;
const loadDoneSteps = (trackId: number): number[] =>
  storage.getObject<number[]>(doneStepsKey(trackId)) ?? [];
const persistDoneStep = (trackId: number, stepId: number): void => {
  const cur = loadDoneSteps(trackId);
  if (!cur.includes(stepId)) storage.setObject(doneStepsKey(trackId), [...cur, stepId]);
};
const clearDoneSteps = (trackId: number): void => storage.remove(doneStepsKey(trackId));

/** True when a server error is the "already answered" 409 (a locked ref re-submitted). */
const isAlreadyAnswered = (e: unknown): boolean => {
  const d = (e as { details?: unknown })?.details;
  return typeof d === 'string' && /already\s+answered/i.test(d);
};

export const TrackRunnerScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const { trackId, expired: expiredParam } = params;
  const tone = C.orange;
  const qc = useQueryClient();

  const q = useTrack(trackId);
  const runner = q.data;
  // Prefetch the note in parallel with getTrack so the Notes panel opens already
  // populated — no empty flash while it fetches on open (QA).
  useNotes(trackId);
  const steps = useMemo(
    () => [...(runner?.steps ?? [])].sort((a, b) => a.order - b.order),
    [runner],
  );

  // Steps completed — seeded from the persisted mirror (SC-030) so a cold re-entry resumes at
  // the next checkpoint even before/without getTrack reporting `state:'done'`. Server `state`
  // still adds to this on refetch; the two are OR'd in `isDone`.
  const [doneLocal, setDoneLocal] = useState<number[]>(() => loadDoneSteps(trackId));
  const isDone = (st: RunnerStep): boolean => st.state === 'done' || doneLocal.includes(st.id);
  const firstOpenIdx = steps.findIndex((st) => !isDone(st));
  const completed = steps.filter(isDone).length;
  const allDone = steps.length > 0 && completed === steps.length;
  const totalMins = steps.reduce((acc, st) => acc + (st.duration_min ?? 0), 0);
  const isCompleted = runner?.status === 'completed';

  const [active, setActive] = useState<number | null>(null);
  const [celebrate, setCelebrate] = useState<CompleteResult | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  // Round-2 §3 — past-due lockout. Seeded from the tracks-list hint (instant), then
  // confirmed by getTrack, and finally forced on if a submit comes back 403.
  const [expiredHit, setExpiredHit] = useState(false);
  // `status: 'ended'` is how getTrack reports a track whose window has closed — it carries no
  // `expired` flag at all, so relying on that alone let an ended track open fully interactive
  // and only fail at the 403 on the first answer.
  const trackExpired =
    expiredParam === true || runner?.expired === true || runner?.status === 'ended' || expiredHit;
  const onExpired = (): void => {
    setExpiredHit(true);
    setActive(null);
    showAlert("This track's due date has passed — it's now view-only.");
  };
  // The recheck-checkpoint finalize summary (score + before/after/lift) — shown on
  // the end-of-track result card before routing home.
  const [recheckSummary, setRecheckSummary] = useState<CheckpointSummary | null>(null);

  // A step finished (markStep / submit succeeded): mark done, resync in the
  // background, auto-open the next step (matching the web's auto-advance).
  const finishStep = (stepId: number, progress?: StepProgress): void => {
    setDoneLocal((d) => (d.includes(stepId) ? d : [...d, stepId]));
    // SC-030: persist the finalized step so resume survives a cold re-entry (see doneStepsKey).
    persistDoneStep(trackId, stepId);
    // Step is finalized — the server now owns its answers; drop the local resume cache.
    clearSavedAnswers(trackId, stepId);
    if (progress?.summary) setRecheckSummary(progress.summary);
    void qc.invalidateQueries({ queryKey: catchupKeys.track(trackId) });
    void qc.invalidateQueries({ queryKey: catchupKeys.tracks() });
    // Keep Remedial Outcomes & Logs in sync — its card counts + drawer step list read
    // this track too (its queries live under the 'outcomes' key).
    void qc.invalidateQueries({ queryKey: ['outcomes'] });
    const idx = steps.findIndex((st) => st.id === stepId);
    const nextIdx = steps.findIndex((st, j) => j > idx && !isDone(st) && st.id !== stepId);
    setActive(nextIdx > -1 ? nextIdx : null);
  };

  // POST /completeTrack — finalize + measured lift → celebration.
  const finish = (): void => {
    showLoader('Logging your outcome…');
    catchupApi
      .completeTrack({ track_id: trackId })
      .then((r) => {
        // Track finished — the persisted resume mirror is no longer needed (SC-030).
        clearDoneSteps(trackId);
        void qc.invalidateQueries({ queryKey: catchupKeys.tracks() });
        void qc.invalidateQueries({ queryKey: ['outcomes'] });
        setCelebrate(r);
      })
      .catch(alertError)
      .finally(hideLoader);
  };

  // Android hardware back: while a step detail is open, close it instead of popping
  // the whole runner (matches the prototype's overlay back). iOS uses the on-screen
  // back button; disable the swipe-to-pop gesture while a step is open (below).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notesOpen) {
        setNotesOpen(false);
        return true;
      }
      if (active != null) {
        setActive(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [active, notesOpen]);
  useEffect(() => {
    // GC_015 — iOS swipe-back is disabled app-wide; keep it off regardless of the active item.
    navigation.setOptions({ gestureEnabled: false });
  }, [active, navigation]);

  const celebrateSubtitle =
    celebrate == null
      ? undefined
      : celebrate.outcome === 'improved'
        ? 'Measured lift on your recheck — logged in Remedial Outcomes & Logs.'
        : celebrate.outcome === 'declined'
          ? 'The recheck dipped this time — logged for another pass.'
          : 'Logged in Remedial Outcomes & Logs — your next check shows the change.';

  return (
    <View style={styles.root}>
      {/* ── STEP LIST ── */}
      <View style={[styles.header, { paddingTop: 14 + insets.top }]}>
        <Touchable
          accessibilityLabel="Close"
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
        >
          <Icon.x size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.hTitle}>Catch-up track</Text>
          {/* Long track titles (the topics joined by " & ") are capped at two lines
              with an ellipsis so the header stays a fixed height (QA #4). */}
          <Text style={styles.hSub} numberOfLines={2} ellipsizeMode="tail">
            {runner ? runner.title : `Track #${trackId}`}
          </Text>
        </View>
        {/* Track progress bar — like the web runner's top bar beside "Notes" (QA BUG_005). */}
        {runner && steps.length > 0 ? (
          <View
            accessibilityLabel={`${completed} of ${steps.length} steps done`}
            style={styles.hProgress}
          >
            <View
              style={[
                styles.hProgressFill,
                {
                  width: `${Math.round((completed / steps.length) * 100)}%`,
                  backgroundColor: tone.solid,
                },
              ]}
            />
          </View>
        ) : null}
        {/* QA: per-track notes, like the web runner's "Notes" panel. */}
        {runner ? (
          <Touchable
            accessibilityLabel="Notes"
            onPress={() => setNotesOpen(true)}
            style={styles.notesBtn}
          >
            <Icon.edit size={13} color={tone.ink} />
            <Text style={[styles.notesBtnText, { color: tone.ink }]}>Notes</Text>
          </Touchable>
        ) : null}
      </View>

      {q.isPending ? (
        <View style={styles.tabLoading}>
          <Loader label="Building your track…" />
        </View>
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
          >
            {trackExpired ? (
              <View style={styles.pastDueBanner}>
                <Icon.flag size={13} color={ST.danger} />
                <Text style={styles.pastDueText}>
                  Past due — view only. You can still read the material, but answers can’t be
                  submitted.
                </Text>
              </View>
            ) : null}
            <View style={styles.summaryRow}>
              <Ring
                value={steps.length > 0 ? Math.round((completed / steps.length) * 100) : 0}
                size={50}
                stroke={6}
                color={tone.solid}
              >
                <Text style={styles.ringLabel}>
                  {completed}/{steps.length}
                </Text>
              </Ring>
              <View>
                <Text style={styles.summaryTitle}>
                  {allDone ? 'All steps done' : 'Open a step to begin'}
                </Text>
                <Text style={styles.summarySub}>
                  Auto-built from your weak spots{totalMins > 0 ? ` · ~${totalMins} min` : ''}
                </Text>
              </View>
            </View>

            <View>
              {steps.map((st, i) => {
                const k = TRACK_STEP_KINDS[st.kind] ?? READ_META;
                const KI = Icon[k.icon];
                const stepDone = isDone(st);
                // Sequence is enforced like the web runner: only done steps and the
                // first open one are tappable. EXCEPTION: a past-due (view-only) track
                // unlocks every step so the student can still open each practice /
                // checkpoint to review its questions & answers.
                const locked = !trackExpired && !stepDone && i !== firstOpenIdx;
                const last = i === steps.length - 1;
                return (
                  <View key={st.id} style={styles.stepRow}>
                    <View style={styles.stepRail}>
                      <View
                        style={[
                          styles.stepMarker,
                          {
                            borderWidth: stepDone ? 0 : 1.5,
                            borderColor: k.tone.solid,
                            backgroundColor: stepDone ? k.tone.solid : k.tone.soft,
                            opacity: locked ? 0.45 : 1,
                          },
                        ]}
                      >
                        {stepDone ? (
                          <Icon.check size={15} color={inkOn(k.tone.solid)} />
                        ) : (
                          <KI size={14} color={k.tone.solid} />
                        )}
                      </View>
                      {!last ? <View style={styles.stepConnector} /> : null}
                    </View>
                    <Touchable
                      accessibilityLabel={st.title}
                      disabled={locked}
                      onPress={() => setActive(i)}
                      style={[styles.stepCardWrap, { marginBottom: last ? 0 : 12 }]}
                    >
                      <View
                        style={[
                          styles.stepCard,
                          {
                            borderColor: stepDone ? `${k.tone.solid}55` : T.line,
                            opacity: locked ? 0.55 : 1,
                          },
                        ]}
                      >
                        <View style={styles.stepBadgeRow}>
                          <Text
                            style={[
                              styles.stepKind,
                              { color: k.tone.ink, backgroundColor: k.tone.soft },
                            ]}
                          >
                            {k.label}
                          </Text>
                          {st.duration_min != null ? (
                            <Text style={styles.stepMins}>{st.duration_min} min</Text>
                          ) : null}
                          {stepDone ? <Text style={styles.stepDone}>DONE</Text> : null}
                        </View>
                        <View style={styles.stepBody}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.stepTitle}>{st.title}</Text>
                            {st.blurb ? <Text style={styles.stepDetail}>{st.blurb}</Text> : null}
                          </View>
                          {!locked ? (
                            <View style={styles.stepOpen}>
                              <Text style={[styles.stepOpenText, { color: k.tone.ink }]}>
                                {stepDone || trackExpired ? 'Review' : 'Open'}
                              </Text>
                              <Icon.arrowRight size={13} color={k.tone.solid} />
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </Touchable>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* QA #4 — no finish CTA for an already-completed track; §3 — none while
              past-due (the track is view-only, there's nothing to log). */}
          {!isCompleted && !trackExpired ? (
            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <PrimaryButton
                label={allDone ? 'Finish & log outcome' : `${steps.length - completed} steps left`}
                leftIcon="check"
                tone={tone}
                onPress={finish}
                disabled={!allDone}
                style={{ width: '100%' }}
              />
            </View>
          ) : null}
        </>
      )}

      {/* ── STEP DETAIL (overlay) ── */}
      {active != null && steps[active] ? (
        <StepDetail
          // Keyed by step id so quiz/pager state resets when auto-advancing steps.
          key={steps[active]!.id}
          step={steps[active]!}
          index={active}
          total={steps.length}
          trackId={trackId}
          // Review mode for a done step, OR a past-due/ended track: EVERY step becomes
          // view-only, reads included. Read steps used to stay actionable here, which left
          // "Mark as read" live on a closed track — the student could still record progress
          // against work whose window has shut. Content is still fully readable; only the
          // footer changes to plain forward navigation.
          readOnly={isDone(steps[active]!) || trackExpired}
          isLast={active === steps.length - 1}
          tone={tone}
          onBack={() => setActive(null)}
          // QA: reopening a completed step should move forward, not "back to track".
          onNext={() => setActive(active + 1 < steps.length ? active + 1 : null)}
          onFinish={finishStep}
          onExpired={onExpired}
        />
      ) : null}

      <Celebration
        visible={celebrate != null}
        onClose={() => {
          setCelebrate(null);
          navigation.goBack();
        }}
        xp={celebrate?.lift ?? null}
        // QA: a declining outcome is a "drop", not a "lift".
        unit={
          celebrate && (celebrate.outcome === 'declined' || (celebrate.lift ?? 0) < 0)
            ? '% drop'
            : '% lift'
        }
        accent={tone}
        title="Catch-up complete!"
        subtitle={celebrateSubtitle}
        // CR: end-of-track result card — recheck score + before→after, from the summary.
        summary={
          recheckSummary
            ? {
                scorePct: recheckSummary.score_pct,
                beforePct: recheckSummary.before_pct,
                afterPct: recheckSummary.after_pct,
              }
            : undefined
        }
        // QA: two actions — jump to outcomes, or back to the tracks list.
        primaryLabel="View outcomes"
        onPrimary={() => {
          setCelebrate(null);
          navigation.goBack();
          (navigation.getParent() as { navigate: (n: string) => void } | undefined)?.navigate(
            'outcomes',
          );
        }}
        secondaryLabel="Back to tracks"
        onSecondary={() => {
          setCelebrate(null);
          navigation.goBack();
        }}
      />

      <NotesPanel
        trackId={trackId}
        trackTitle={runner?.title ?? `Track #${trackId}`}
        visible={notesOpen}
        onClose={() => setNotesOpen(false)}
        tone={tone}
      />
    </View>
  );
};

// ── Step detail overlay ─────────────────────────────────────────────
const StepDetail = ({
  step,
  index,
  total,
  trackId,
  readOnly,
  isLast,
  tone,
  onBack,
  onNext,
  onFinish,
  onExpired,
}: {
  step: RunnerStep;
  index: number;
  total: number;
  trackId: number;
  readOnly: boolean;
  isLast: boolean;
  tone: (typeof C)['orange'];
  onBack: () => void;
  onNext: () => void;
  onFinish: (stepId: number, progress?: StepProgress) => void;
  /** §3 — called when a submit returns 403 (due date passed): flip the track view-only. */
  onExpired: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const k = TRACK_STEP_KINDS[step.kind] ?? READ_META;

  /** Run one step mutation behind the global blocking loader (app-wide pattern). */
  const run = (label: string, fn: () => Promise<StepProgress>, doneToast: string): void => {
    showLoader(label);
    fn()
      .then((r) => {
        showToast(r.score_pct != null ? `Scored ${Math.round(r.score_pct)}% — saved` : doneToast);
        onFinish(step.id, r);
      })
      .catch((e) => {
        if (isForbidden(e)) {
          onExpired(); // due date passed mid-run → view-only, don't show a raw error
          return;
        }
        alertError(e);
      })
      .finally(hideLoader);
  };

  const markRead = (): void =>
    run(
      'Saving…',
      () => catchupApi.markStep({ track_id: trackId, step_id: step.id, watch_pct: null }),
      'Marked as read',
    );

  // CR: commit + lock ONE answer as it's given (POST /submitAnswer). Reveal comes
  // from the response's correct_option_id — the payload doesn't carry the key.
  const commitAnswer = (
    item: QuizItem,
    optionId: number,
  ): Promise<{ correctOptionId: number | null; correct: boolean }> =>
    catchupApi
      .submitAnswer({
        track_id: trackId,
        step_id: step.id,
        ref_id: item.refId,
        ref_table: item.refTable,
        option_id: optionId,
      })
      .then((r) => {
        // Mirror the locked answer locally so a mid-step re-entry resumes here
        // instead of restarting at Q1 / re-submitting (BUG_010/011).
        persistAnswer(trackId, step.id, item.refId, {
          optionId,
          correctOptionId: r.correct_option_id,
          correct: r.correct,
        });
        return { correctOptionId: r.correct_option_id, correct: r.correct };
      })
      .catch((e) => {
        // The ref is already locked server-side (answered in a prior session whose
        // local cache was cleared). Don't leave the student stuck on a 409 — accept
        // it as committed and move on rather than blocking navigation (BUG_011).
        if (isAlreadyAnswered(e)) return { correctOptionId: null, correct: false };
        // §3 — the track's due date passed: flip to view-only instead of erroring.
        if (isForbidden(e)) {
          onExpired();
          throw e;
        }
        alertError(e);
        throw e; // network/other: keep the option unlocked so the student can retry
      });

  // CR: answers are already saved per-question, so finalize needs no responses.
  const finalizeQuiz = (): void => {
    if (readOnly) {
      // Already scored — reviewing. Move forward to the next step (QA), or close on the last.
      onNext();
      return;
    }
    const isCheckpoint = step.kind === 'checkpoint';
    run(
      'Finishing…',
      () =>
        isCheckpoint
          ? catchupApi.submitCheckpoint({ track_id: trackId, step_id: step.id })
          : catchupApi.submitPractice({ track_id: trackId, step_id: step.id }),
      'Saved',
    );
  };

  // Answers committed in an earlier unfinalized visit (BUG_010/011). Read once per
  // step so re-entry resumes at the first unanswered question.
  const savedAnswers = useMemo(() => loadSavedAnswers(trackId, step.id), [trackId, step.id]);

  const quizItems: QuizItem[] = useMemo(
    () =>
      (step.questions ?? []).map((qq) => ({
        refId: qq.ref_id,
        refTable: qq.ref_table,
        text: htmlToText(qq.text),
        options: qq.options.map((o) => ({
          id: o.id,
          text: htmlToText(o.text),
          // Gated key: is_answer is only present on already-answered questions.
          correct: o.is_answer == null ? undefined : o.is_answer === 1,
        })),
        chosenOptionId: qq.chosen_option_id,
      })),
    [step],
  );

  const quizCta = readOnly
    ? isLast
      ? 'Back to track'
      : 'Next step'
    : step.kind === 'checkpoint'
      ? step.role === 'recheck'
        ? 'Finish checkpoint'
        : 'Save checkpoint & continue'
      : 'Continue';

  const checkpointNote =
    step.role === 'baseline_diagnostic'
      ? 'A quick pre-check to measure where you start.'
      : 'A short recheck to confirm the gap actually closed.';

  return (
    <View style={styles.detailRoot}>
      <View style={[styles.detailHeader, { paddingTop: 12 + insets.top }]}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.iconBtn}>
          <Icon.chevronLeft size={17} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.detailEyebrow, { color: k.tone.ink }]}>
            {k.label} · step {index + 1} of {total}
          </Text>
          {/* Uncapped — step titles carry the full topic name. */}
          <Text style={styles.detailTitle}>{step.title}</Text>
          {/* The topic's gap/standing line, below the title — like the web runner
              (QA BUG_005). The backend fills `blurb` with the per-topic context. */}
          {step.blurb ? (
            <Text style={styles.detailSub} numberOfLines={2}>
              {step.blurb}
            </Text>
          ) : null}
        </View>
      </View>

      {step.kind === 'read' ? (
        <ReadStep
          step={step}
          tone={tone}
          readOnly={readOnly}
          isLast={isLast}
          onDone={markRead}
          onBack={onBack}
          onNext={onNext}
        />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: 24 + insets.bottom,
            gap: 14,
          }}
          showsVerticalScrollIndicator={false}
        >
          {step.kind === 'checkpoint' ? (
            <View style={[styles.checkpointNote, { backgroundColor: tone.soft }]}>
              <Icon.flag size={14} color={tone.solid} />
              <Text style={[styles.checkpointNoteText, { color: tone.ink }]}>{checkpointNote}</Text>
            </View>
          ) : (
            <Text style={styles.leadText}>
              Answer all {quizItems.length} questions to finish this set. Each answer is saved as
              you go, and your score appears once you submit.
            </Text>
          )}
          {quizItems.length > 0 ? (
            <MiniQuiz
              questions={quizItems}
              tone={tone}
              ctaLabel={quizCta}
              readOnly={readOnly}
              savedAnswers={savedAnswers}
              onCommit={commitAnswer}
              onComplete={finalizeQuiz}
            />
          ) : (
            <Text style={styles.leadText}>No questions attached to this step yet.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
};

// ── Read step: resources pager (concept_card / simulation / ai_note) ─
const ReadStep = ({
  step,
  tone,
  readOnly,
  isLast,
  onDone,
  onBack,
  onNext,
}: {
  step: RunnerStep;
  tone: (typeof C)['orange'];
  readOnly: boolean;
  isLast: boolean;
  onDone: () => void;
  onBack: () => void;
  onNext: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const resources = step.resources ?? [];
  const [ri, setRi] = useState(0);
  // A completed read step reopens in review — show every resource as already
  // seen (QA: the read ticks must not disappear after finishing the phase).
  const [seen, setSeen] = useState<number[]>(() => (readOnly ? resources.map((_, i) => i) : [0]));
  const res = resources[ri];

  // Fetch the resource page ourselves and append the background-strip <style> to it before
  // handing it to the WebView as inline html — appending to a `uri` source isn't possible,
  // and a post-load injectedJavaScript pass alone didn't reliably take effect. Falls back to
  // loading res.url directly (with the injectedJavaScript as a weaker safety net) if the
  // fetch fails, so a broken/CORS'd resource still opens instead of showing nothing.
  const [patchedHtml, setPatchedHtml] = useState<string | null>(null);
  const [patchFailed, setPatchFailed] = useState(false);
  useEffect(() => {
    setPatchedHtml(null);
    setPatchFailed(false);
    const url = res?.url;
    if (!url) return undefined;
    let cancelled = false;
    fetch(url)
      .then((r) => r.text())
      .then((html) => {
        if (!cancelled) setPatchedHtml(html + STRIP_PAGE_BG_TAG);
      })
      .catch(() => {
        if (!cancelled) setPatchFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [res?.url]);

  const goTo = (i: number): void => {
    if (i < 0 || i >= resources.length) return;
    setRi(i);
    setSeen((sn) => (sn.includes(i) ? sn : [...sn, i]));
  };

  const paragraphs =
    res?.type === 'ai_note'
      ? (res.body ?? res.note ?? '').split(/\n{2,}/).filter((para) => para.trim().length > 0)
      : null;

  // Listen + language, as on web. Only a concept card has narration to fetch — an ai_note
  // is generated text and a simulation is interactive, neither backed by a
  // topic_concept_summary row — so for those tcsIdOf returns null and the bar hides
  // rather than offering a button that can only fail.
  const tcsId = tcsIdOf(res);

  return (
    <View style={{ flex: 1 }}>
      {resources.length > 1 ? (
        <View style={styles.pagerRow}>
          {resources.map((_, i) => {
            const visited = seen.includes(i) && i !== ri;
            const current = i === ri;
            return (
              <Touchable
                key={i}
                accessibilityLabel={`Resource ${i + 1}`}
                onPress={() => goTo(i)}
                style={[
                  styles.pagerDot,
                  {
                    backgroundColor: current ? tone.solid : visited ? ST.successSoft : T.surface,
                    borderColor: current ? tone.solid : visited ? ST.success : T.line,
                  },
                ]}
              >
                {visited ? (
                  <Icon.check size={11} color={ST.success} />
                ) : (
                  <Text
                    style={[styles.pagerDotText, { color: current ? inkOn(tone.solid) : T.muted }]}
                  >
                    {i + 1}
                  </Text>
                )}
              </Touchable>
            );
          })}
          <Text style={styles.pagerCount}>
            {ri + 1} / {resources.length}
          </Text>
        </View>
      ) : null}

      {tcsId != null ? <ListenBar tcsId={tcsId} tone={tone} /> : null}

      <View style={styles.resourceArea}>
        {res == null ? (
          <Text style={[styles.readPara, { padding: 16 }]}>
            {'No content attached — mark as read to continue.'}
          </Text>
        ) : paragraphs ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            {res.label ? <Text style={styles.resourceLabel}>{res.label}</Text> : null}
            {paragraphs.map((para, i) => (
              <Text key={i} style={styles.readPara}>
                {para.trim()}
              </Text>
            ))}
          </ScrollView>
        ) : res.url ? (
          patchedHtml || patchFailed ? (
            <WebView
              key={res.url}
              source={patchedHtml ? { html: patchedHtml, baseUrl: res.url } : { uri: res.url }}
              style={{ flex: 1, backgroundColor: T.surface }}
              injectedJavaScript={STRIP_PAGE_BG_JS}
              startInLoadingState
              renderLoading={() => (
                <View style={[StyleSheet.absoluteFill, styles.webLoading]}>
                  <ActivityIndicator color={tone.solid} />
                </View>
              )}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.webLoading]}>
              <ActivityIndicator color={tone.solid} />
            </View>
          )
        ) : (
          <Text style={[styles.readPara, { padding: 16 }]}>{res.note ?? res.label ?? ''}</Text>
        )}
      </View>

      <View style={[styles.readFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {resources.length > 1 ? (
          <View style={styles.prevNextRow}>
            <Touchable
              accessibilityLabel="Previous resource"
              disabled={ri === 0}
              onPress={() => goTo(ri - 1)}
              style={[styles.navBtn, { opacity: ri === 0 ? 0.45 : 1 }]}
            >
              <Icon.chevronLeft size={14} color={T.muted} />
              <Text style={styles.navBtnText}>Prev</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Next resource"
              disabled={ri >= resources.length - 1}
              onPress={() => goTo(ri + 1)}
              style={[styles.navBtn, { opacity: ri >= resources.length - 1 ? 0.45 : 1 }]}
            >
              <Text style={styles.navBtnText}>Next</Text>
              <Icon.chevronRight size={14} color={T.muted} />
            </Touchable>
          </View>
        ) : null}
        <PrimaryButton
          // QA: a completed read step reopens in review — advance to the next step
          // rather than jumping "back to track" (unless it's the last step).
          label={readOnly ? (isLast ? 'Back to track' : 'Next step') : 'Mark as read'}
          leftIcon="check"
          tone={tone}
          onPress={readOnly ? (isLast ? onBack : onNext) : onDone}
          style={{ width: '100%' }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  header: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink, lineHeight: 22 },
  hSub: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  hProgress: {
    width: 72,
    height: 6,
    borderRadius: 3,
    backgroundColor: T.line,
    overflow: 'hidden',
    marginRight: 4,
  },
  hProgressFill: { height: '100%', borderRadius: 3 },
  notesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  notesBtnText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  pastDueBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: ST.dangerSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  pastDueText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: ST.danger,
    fontFamily: FONTS.sansMedium,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 },
  ringLabel: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.ink },
  summaryTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  summarySub: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  stepRow: { flexDirection: 'row', gap: 11, alignItems: 'stretch' },
  stepRail: { alignItems: 'center' },
  stepMarker: {
    width: 30,
    height: 30,
    borderRadius: 9,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepConnector: { flex: 1, width: 2, backgroundColor: T.line, marginTop: 2 },
  stepCardWrap: { flex: 1, minWidth: 0 },
  stepCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  // Wraps so kind + duration + DONE never push past the step card's border.
  stepBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
    marginBottom: 3,
  },
  stepKind: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  stepMins: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  stepDone: { marginLeft: 'auto', fontSize: 9.5, fontFamily: FONTS.monoBold, color: ST.success },
  stepBody: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  stepDetail: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 3 },
  stepOpen: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepOpenText: { fontSize: 11.5, fontFamily: FONTS.sansBold },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  // detail overlay
  detailRoot: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bg, zIndex: 20 },
  detailHeader: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailEyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 1 },
  detailSub: { fontSize: 11.5, color: T.muted, lineHeight: 16, marginTop: 3 },
  readPara: { fontSize: 14.5, color: T.ink, lineHeight: 25 },
  resourceLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  // read-step pager (functionality from the web runner — no prototype UI existed)
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  pagerDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerDotText: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  pagerCount: { marginLeft: 4, fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  // Full-width, no side margin or rounded frame — the resource itself (its own gradient
  // header, white body) IS the card; a wrapping frame around it just insets it and reads
  // as a smaller boxed-in card instead of the full-page layout the web/faculty course
  // page uses. Small top/bottom gaps stay so it doesn't sit flush against the
  // language/Listen pill row above or the Prev/Next footer below.
  resourceArea: { flex: 1, marginTop: 12, marginBottom: 12, backgroundColor: T.surface },
  webLoading: { alignItems: 'center', justifyContent: 'center', backgroundColor: T.surface },
  readFooter: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 10,
  },
  prevNextRow: { flexDirection: 'row', justifyContent: 'space-between' },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  navBtnText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  leadText: { fontSize: 13, color: T.muted, lineHeight: 21 },
  checkpointNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  checkpointNoteText: { flex: 1, fontSize: 12.5, lineHeight: 18 },
});
