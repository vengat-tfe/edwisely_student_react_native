// One campaign (or one subject of a semester campaign) — renders the answer form, the
// read-only review, the post-submit thank-you and the unavailable state (web
// FeedbackForm / FeedbackReview / FeedbackSubmitted / FeedbackUnavailable, orchestrated
// the way Feedbacks.tsx does). Drafts are local and mirrored on-device (MMKV) as they're
// typed; a never-submitted response also autosaves to the server, an edit of a submitted
// one stays on the device until its Submit.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showAlert, showToast } from '@core/utils';

import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import { QuestionCard } from '../components/QuestionCard';
import {
  Banner,
  Bar,
  ErrorStrip,
  OutlineButton,
  PageHeader,
  pctOf,
  PrimaryButton,
  SectionLabel,
} from '../components/ui';
import {
  allQuestions,
  buildAnswerPayload,
  countAnswered,
  FB_PAGE_THRESHOLD,
  firstSectionIndexOf,
  hasUnsavedChanges,
  initialView,
  seedDrafts,
  serverSavable,
  sortedSubjects,
  subjectStatus,
  unavailableMessage,
} from '../data';
import { useFeedbackForm, useFeedbackMutations, useSemesterHub } from '../hooks/useFeedback';
import { useCoalesced, useFeedbackCampaignEvents } from '../hooks/useFeedbackRealtime';
import { Icon } from '../Icons';
import { FeedbackValidationError } from '../services/feedbackApi';
import { FONTS, PRIMARY, ST, T } from '../theme';
import {
  emptyAnswer,
  type AnswerDraft,
  type AnswerDraftStore,
  type FeedbackFormData,
  type FeedbackStackParamList,
} from '../types';
import { clearDraftMirror, readDraftMirror, writeDraftMirror } from '../utils/draftStorage';

type Nav = NativeStackNavigationProp<FeedbackStackParamList, 'FeedbackResponse'>;
type Route = RouteProp<FeedbackStackParamList, 'FeedbackResponse'>;
type View_ = 'form' | 'review' | 'submitted';

const AUTOSAVE_MS = 1500;
const sigOf = (form: FeedbackFormData, drafts: AnswerDraftStore): string =>
  JSON.stringify(buildAnswerPayload(form, drafts));
/** Plain IST "2026-06-20 23:59:00" → epoch ms (0 when absent/unparseable). */
const epochOf = (raw: string | null): number => {
  const t = raw ? new Date(raw.replace(' ', 'T')).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
};

export const FeedbackResponseScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { feedbackId, csmId: rawCsm } = useRoute<Route>().params;
  const csmId = rawCsm ?? null;
  const insets = useSafeAreaInsets();
  const uid = useAppSelector(selectAuthProfile)?.user_id ?? 'anon';

  const formQ = useFeedbackForm(feedbackId, csmId);
  const form = formQ.data;
  const { saveDraft, submit } = useFeedbackMutations(feedbackId, csmId);

  const [view, setView] = useState<View_ | null>(null);
  const [drafts, setDrafts] = useState<AnswerDraftStore>({});
  const [missing, setMissing] = useState<string[] | null>(null);
  const [section, setSection] = useState(0);
  // "View my answers" from the thank-you screen — Back returns there, not to the list.
  const [reviewFromSubmitted, setReviewFromSubmitted] = useState(false);

  const hubQ = useSemesterHub(feedbackId, csmId != null && view === 'submitted');
  const scrollRef = useRef<ScrollView>(null);
  const scrollTop = (): void => scrollRef.current?.scrollTo({ y: 0, animated: true });

  // ── seeding: the per-question `answer` IS the response on record ──
  const lastSavedSig = useRef<string | null>(null);
  const failedSig = useRef<string | null>(null);
  const viewRef = useRef<View_ | null>(null);
  viewRef.current = view;

  // ── on-device draft mirror (survives the app being killed) ──
  /** The mirrored edits merged over `seeded`, or null when there's nothing worth
   *  restoring — clean, no longer editable, or older than a submit that happened since
   *  (e.g. on the web). A stale mirror is cleared. Questions no longer on the form drop. */
  const restoreMirror = (
    f: FeedbackFormData,
    seeded: AnswerDraftStore,
  ): AnswerDraftStore | null => {
    const mirror = readDraftMirror(uid, feedbackId, csmId);
    if (!mirror) return null;
    if (!mirror.dirty || !f.is_editable || epochOf(f.submitted_at) > mirror.updatedAt) {
      clearDraftMirror(uid, feedbackId, csmId);
      return null;
    }
    const merged = { ...seeded };
    for (const [id, d] of Object.entries(mirror.drafts)) {
      if (id in seeded && d) merged[id] = d;
    }
    return merged;
  };

  useEffect(() => {
    if (!form) return;
    // Never reseed mid-edit — that would replace in-progress drafts.
    if (viewRef.current === 'form') return;
    const seeded = seedDrafts(form);
    lastSavedSig.current = sigOf(form, seeded);
    if (viewRef.current === null) {
      // Unsaved edits left on the device reopen straight into the form, where they were
      // being made (the web keeps its /form URL across a reload the same way).
      const restored = restoreMirror(form, seeded);
      setDrafts(restored ?? seeded);
      setView(restored ? 'form' : initialView(form));
      return;
    }
    setDrafts(seeded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, formQ.dataUpdatedAt]);

  // Mirror every edit immediately; dirty = differs from what the server has.
  useEffect(() => {
    if (!form || view !== 'form' || !form.is_editable) return;
    writeDraftMirror(uid, feedbackId, csmId, drafts, sigOf(form, drafts) !== lastSavedSig.current);
  }, [form, view, drafts, uid, feedbackId, csmId]);

  // ── autosave (never-submitted, editable responses only) ──
  const latest = useRef({ form, drafts, view, uid });
  latest.current = { form, drafts, view, uid };
  const mutateSave = saveDraft.mutateAsync;

  /** A server save of `sig` landed — the mirror is clean unless edits kept coming. */
  const markSaved = useCallback(
    (sig: string): void => {
      lastSavedSig.current = sig;
      const { form: f, drafts: d, uid: u } = latest.current;
      if (f && sigOf(f, d) === sig) writeDraftMirror(u, feedbackId, csmId, d, false);
    },
    [feedbackId, csmId],
  );

  const flush = useCallback((): void => {
    const { form: f, drafts: d, view: v } = latest.current;
    if (!f || v !== 'form' || !serverSavable(f)) return;
    const sig = sigOf(f, d);
    if (sig === lastSavedSig.current) return;
    mutateSave(buildAnswerPayload(f, d))
      .then(() => markSaved(sig))
      .catch(() => {
        // Once per payload — a retry of the same answers doesn't re-toast.
        if (failedSig.current === sig) return;
        failedSig.current = sig;
        showToast("Couldn't save your answers — check your connection.");
      });
  }, [mutateSave, markSaved]);

  useEffect(() => {
    if (view !== 'form') return;
    const t = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [drafts, view, flush]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  // ── realtime: campaign closed / deleted / audience changed ──
  // Silent re-check; the seed effect never reseeds while editing, so drafts are untouched.
  // The server decides: a refusal (closed, trashed, no longer assigned) leaves the screen.
  const recheckForm = useCallback((): void => {
    void formQ.refetch().then((res) => {
      if (res.isError) {
        showAlert(unavailableMessage(res.error), () => navigation.goBack());
        return;
      }
      if (viewRef.current === 'form' && res.data && !res.data.is_editable) {
        showAlert('This feedback is no longer open for responses.');
        setView('review');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formQ.refetch, navigation]);
  const recheckSoon = useCoalesced(recheckForm);
  useFeedbackCampaignEvents(feedbackId, recheckSoon);

  // ── editing ──
  const setAnswer = (id: string, d: AnswerDraft): void => {
    setDrafts((prev) => ({ ...prev, [id]: d }));
    setMissing((m) => (m ? m.filter((x) => x !== id) : m));
  };

  const cancelEdit = (): void => {
    // An edit of a submitted response never reached the server, so the form's answers
    // are still what's on record — reseed from them, and drop the mirrored edits.
    clearDraftMirror(uid, feedbackId, csmId);
    if (form) setDrafts(seedDrafts(form));
    setMissing(null);
    setSection(0);
    setView('review');
  };

  const startEdit = (): void => {
    if (form) {
      const restored = restoreMirror(form, seedDrafts(form));
      if (restored) setDrafts(restored);
    }
    setMissing(null);
    setSection(0);
    setReviewFromSubmitted(false);
    setView('form');
  };

  const sections = form?.sections ?? [];
  const allQs = form ? allQuestions(form) : [];
  const paged = sections.length > 1 && allQs.length > FB_PAGE_THRESHOLD;
  const sectionIdx = Math.min(section, Math.max(0, sections.length - 1));
  const currentSection = paged ? (sections[sectionIdx] ?? null) : null;
  const isLast = !paged || sectionIdx === sections.length - 1;

  const handleNext = async (): Promise<void> => {
    if (!form) return;
    if (serverSavable(form)) {
      try {
        const sig = sigOf(form, drafts);
        await mutateSave(buildAnswerPayload(form, drafts));
        markSaved(sig);
      } catch {
        showAlert('Could not save your answers — please try again.');
        return;
      }
    }
    setSection(sectionIdx + 1);
    scrollTop();
  };
  const handlePrev = (): void => {
    setSection(Math.max(0, sectionIdx - 1));
    scrollTop();
  };

  const handleSubmit = async (): Promise<void> => {
    if (!form) return;
    setMissing(null);
    try {
      await submit.mutateAsync(buildAnswerPayload(form, drafts));
      // Recorded on the server — nothing left on the device to restore.
      clearDraftMirror(uid, feedbackId, csmId);
      setView('submitted');
      setReviewFromSubmitted(false);
      scrollTop();
      // Reseeds from the now-recorded answers (the view is no longer 'form').
      void formQ.refetch();
    } catch (err) {
      if (err instanceof FeedbackValidationError) {
        setMissing(err.missing);
        const idx = firstSectionIndexOf(form, err.missing);
        if (paged && idx >= 0) setSection(idx);
        scrollTop();
        return;
      }
      showAlert('Could not submit your feedback — please try again.');
    }
  };

  const handleDoneAfterSubmit = (): void => {
    const hub = hubQ.data;
    if (csmId != null && hub) {
      const next = sortedSubjects(hub).find((s) => {
        if (s.college_subject_mapping_id === csmId) return false;
        const st = subjectStatus(s, hub);
        return st === 'pending' || st === 'reopened';
      });
      if (next) {
        // Replaces this entry, so Back from the next subject goes straight to the hub.
        navigation.replace('FeedbackResponse', {
          feedbackId,
          csmId: next.college_subject_mapping_id,
        });
        return;
      }
    }
    navigation.goBack();
  };

  // ── back: in-screen steps first, then leave ──
  const stepBack = useCallback((): boolean => {
    if (view === 'form' && form?.submitted_at) {
      cancelEdit();
      return true;
    }
    if (view === 'review' && reviewFromSubmitted) {
      setReviewFromSubmitted(false);
      setView('submitted');
      return true;
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, form, reviewFromSubmitted]);

  const onBack = (): void => {
    if (!stepBack()) navigation.goBack();
  };

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', stepBack);
      return () => sub.remove();
    }, [stepBack]),
  );

  // ── render ──
  if (!form || view === null) {
    const failed = formQ.isError && !formQ.isFetching;
    return (
      <View style={styles.screen}>
        <PageHeader title="Feedback" onBack={() => navigation.goBack()} />
        {failed ? (
          <View style={styles.body}>
            <ErrorStrip
              message={unavailableMessage(formQ.error)}
              onRetry={() => void formQ.refetch()}
            />
          </View>
        ) : (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={PRIMARY.solid} />
          </View>
        )}
      </View>
    );
  }

  const isSubject = form.college_subject_mapping_id != null;
  const title = isSubject ? (form.subject_name ?? form.title) : form.title;
  const bodyPad = { paddingBottom: insets.bottom + 36 };
  const titleBold = <Text style={styles.bold}>{title}</Text>;

  if (view === 'submitted') {
    const hub = hubQ.data;
    const showProgress = isSubject && !!hub;
    const progDone = hub?.subject_done ?? 0;
    const progTotal = hub?.subject_total ?? 0;
    const allDone = progTotal > 0 && progDone === progTotal;
    const left = progTotal - progDone;
    return (
      <View style={styles.screen}>
        <PageHeader title="Feedback submitted" onBack={() => navigation.goBack()} />
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, bodyPad]}>
          <View style={styles.thanks}>
            <View style={styles.thanksCircle}>
              <Icon.check size={42} color={ST.success} strokeWidth={2} />
            </View>
            <Text style={styles.thanksTitle}>Thank you for your feedback</Text>
            <Text style={styles.thanksText}>
              Your response on {titleBold} is recorded
              {form.is_anonymous ? ' and stays anonymous' : ''}
              {". Feedback isn't graded, so there's no result to see."}
            </Text>

            {showProgress ? (
              <View style={styles.semCard}>
                <View style={styles.semHead}>
                  <Text style={styles.semLabel}>Semester progress</Text>
                  <Text style={styles.semCount}>
                    {progDone}/{progTotal}
                  </Text>
                </View>
                <Bar value={pctOf(progDone, progTotal)} height={9} />
                <Text style={styles.semNote}>
                  {allDone
                    ? "All subjects complete — you're done!"
                    : `${left} subject${left === 1 ? '' : 's'} left to review.`}
                </Text>
              </View>
            ) : null}

            <View style={styles.thanksActions}>
              <OutlineButton
                label="View my answers"
                onPress={() => {
                  setReviewFromSubmitted(true);
                  setView('review');
                }}
              />
              <PrimaryButton
                label={showProgress && !allDone ? 'Next subject' : 'Done'}
                onPress={handleDoneAfterSubmit}
              />
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (view === 'review') {
    const wasMissed = form.response_status === 'missed';
    const canEdit = !wasMissed && form.is_editable === 1;
    const isReopened = !wasMissed && form.is_reopened === 1;
    const subtitle = wasMissed
      ? 'Closed · no response was recorded'
      : isReopened
        ? 'reopened for another response'
        : canEdit
          ? 'editable until this closes'
          : "responses can't be edited";
    return (
      <View style={styles.screen}>
        <PageHeader title={title} subtitle={subtitle} onBack={onBack} />
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, styles.stack, bodyPad]}>
          <View style={styles.reviewBar}>
            <View
              style={[
                styles.statusChip,
                { backgroundColor: wasMissed ? ST.dangerSoft : ST.successSoft },
              ]}
            >
              <Text style={[styles.statusChipText, { color: wasMissed ? ST.danger : ST.success }]}>
                {wasMissed ? 'Closed' : 'Submitted'}
              </Text>
            </View>
            {canEdit ? (
              <OutlineButton label="Edit" icon={Icon.pencil} small onPress={startEdit} />
            ) : null}
          </View>

          {wasMissed ? (
            <Banner tone="danger" icon={Icon.x}>
              This feedback closed before you submitted a response — no answer was recorded.
            </Banner>
          ) : isReopened ? (
            <Banner tone="warning" icon={Icon.rotateCcw}>
              Your faculty asked you to answer {titleBold} again. Tap Edit above to update your
              response.
            </Banner>
          ) : (
            <Banner tone="success" icon={Icon.check}>
              This is what you submitted. Feedback has no score or result
              {form.is_anonymous ? " — it's shared anonymously with the institution" : ''}
              {canEdit ? '. Tap Edit above to change your answers.' : '.'}
            </Banner>
          )}

          {sections.map((sec, si) => (
            <View key={sec.category_id ?? si} style={styles.stack}>
              {sec.title ? (
                <SectionLabel style={si > 0 ? styles.secGap : styles.secFirst}>
                  {sec.title}
                </SectionLabel>
              ) : null}
              {(sec.questions ?? []).map((q) => (
                <QuestionCard
                  key={q.feedback_question_id}
                  question={q}
                  draft={drafts[q.feedback_question_id] ?? emptyAnswer()}
                  readOnly
                  onChange={() => {}}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  // ── form ──
  const isResubmit = !!form.submitted_at;
  const isReopened = isResubmit && form.is_reopened === 1;
  // Only gates a resubmit — a first submission is governed by the required check.
  const canResubmit = !isResubmit || hasUnsavedChanges(allQs, drafts);
  const sectionQs = currentSection ? (currentSection.questions ?? []) : allQs;
  const sectionCnt = countAnswered(sectionQs, drafts);
  const bodySections = currentSection ? [currentSection] : sections;
  const subtitle = isSubject
    ? (form.faculty_name ?? '')
    : paged
      ? `Section ${sectionIdx + 1} of ${sections.length} · ${currentSection?.title ?? 'General'}`
      : `${allQs.length} questions`;
  const busy = saveDraft.isPending || submit.isPending;
  const missingCount = missing?.length ?? 0;

  return (
    <View style={styles.screen}>
      <PageHeader title={title} subtitle={subtitle || undefined} onBack={onBack} />

      {paged ? (
        <View style={styles.pageStrip}>
          <View style={styles.pageStripHead}>
            <Text style={styles.pageStripText} numberOfLines={1}>
              {currentSection?.title ?? 'General'}
            </Text>
            <Text style={styles.pageStripText}>
              {sectionCnt}/{sectionQs.length} answered
            </Text>
          </View>
          <Bar value={pctOf(sectionCnt, sectionQs.length)} height={6} />
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, styles.stack, bodyPad]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {isResubmit ? (
          isReopened ? (
            <Banner tone="warning" icon={Icon.rotateCcw}>
              Your faculty asked you to answer {titleBold} again. Cancel below to discard changes
              and keep what you already submitted.
            </Banner>
          ) : (
            <Banner tone="success" icon={Icon.check}>
              Editing your submitted response — Cancel below to discard changes and keep what you
              already submitted.
            </Banner>
          )
        ) : null}

        {missingCount > 0 ? (
          <View style={styles.missing}>
            <Icon.x size={15} color={ST.danger} strokeWidth={2} />
            <Text style={styles.missingText}>
              Please answer the {missingCount} required question{missingCount === 1 ? '' : 's'}{' '}
              highlighted below.
            </Text>
          </View>
        ) : null}

        <Banner tone="muted" icon={Icon.shield}>
          {form.is_anonymous ? 'Your rating is anonymous to faculty. ' : ''}
          Required questions are marked <Text style={styles.req}>*</Text>.
        </Banner>

        {bodySections.map((sec, si) => (
          <View key={sec.category_id ?? si} style={styles.stack}>
            {sec.title ? (
              <SectionLabel style={si > 0 ? styles.secGap : styles.secFirst}>
                {sec.title}
              </SectionLabel>
            ) : null}
            {(sec.questions ?? []).map((q) => (
              <QuestionCard
                key={q.feedback_question_id}
                question={q}
                draft={drafts[q.feedback_question_id] ?? emptyAnswer()}
                hasError={!!missing?.includes(q.feedback_question_id)}
                onChange={(d) => setAnswer(q.feedback_question_id, d)}
                onTextBlur={flush}
              />
            ))}
          </View>
        ))}

        <View style={styles.actions}>
          {isResubmit ? (
            <OutlineButton label="Cancel" disabled={busy} onPress={cancelEdit} />
          ) : null}
          {paged && sectionIdx > 0 ? (
            <OutlineButton
              label="Back"
              icon={Icon.chevronLeft}
              disabled={busy}
              onPress={handlePrev}
            />
          ) : null}
          <View style={styles.flex1} />
          {!isLast ? (
            <PrimaryButton
              label="Next"
              trailing={Icon.chevronRight}
              loading={saveDraft.isPending}
              loadingLabel="Saving…"
              disabled={submit.isPending}
              onPress={() => void handleNext()}
            />
          ) : (
            <PrimaryButton
              label={isResubmit ? 'Update feedback' : 'Submit feedback'}
              icon={Icon.check}
              loading={submit.isPending}
              loadingLabel={isResubmit ? 'Updating…' : 'Submitting…'}
              disabled={!canResubmit}
              onPress={() => void handleSubmit()}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  loader: { paddingVertical: 48, alignItems: 'center' },
  body: { paddingTop: 18, paddingHorizontal: 16 },
  stack: { gap: 11 },
  secFirst: { marginTop: 4, marginBottom: 0 },
  secGap: { marginTop: 16, marginBottom: 0 },
  bold: { fontFamily: FONTS.sansBold, color: T.ink },
  req: { color: ST.danger },
  pageStrip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  pageStripHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 5,
  },
  pageStripText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  missing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ST.dangerSoft,
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: 11,
  },
  missingText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: FONTS.sansSemibold,
    color: ST.danger,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  reviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusChip: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999 },
  statusChipText: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.44,
  },
  thanks: { marginTop: 24, alignItems: 'center' },
  thanksCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  thanksTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.4,
    color: T.ink,
    textAlign: 'center',
  },
  thanksText: {
    fontSize: 13.5,
    lineHeight: 21,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginTop: 10,
    maxWidth: 380,
    textAlign: 'center',
  },
  semCard: {
    alignSelf: 'stretch',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginTop: 22,
  },
  semHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  semLabel: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.55,
    color: T.mutedSoft,
  },
  semCount: { fontSize: 12.5, fontFamily: FONTS.monoBold, color: PRIMARY.ink },
  semNote: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.muted, marginTop: 9 },
  thanksActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 24,
  },
});
