// Objective exam runner — 1:1 with the prototype's ObjectiveExam, wired to the
// objective test APIs. Timed (server remaining_test_duration), sectioned MCQ with a
// question palette, mark-for-review, per-answer save, and submit/exit confirm sheets.
// Tab-switch / app-background is logged; exceeding the threshold force-submits.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ExamSessionGuard,
  ViolationBanner,
  type Violation,
  type ViolationType,
} from 'react-native-exam-guard';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { Loader, Touchable } from '@core/components';
import { ensureOnline, hideLoader, showAlert, showLoader } from '@core/utils';

import { Bar, PrimaryButton } from '../components';
import { objErrorMessage, useObjectiveDetails, useObjectiveExam } from '../hooks/useObjectiveTest';
import { OBJ_PROCTOR_EVENT_CODE } from '../services/objectiveApi';
import { ImageViewer, isRichContent, RichText } from '../RichContent';
import { Icon } from '../Icons';
import type { AssessmentsStackParamList, ObjAnswerPayload, ObjQuestionVM } from '../types';
import { clockOf, FONTS, inkOn, ORANGE, REVIEW, ST, T } from '../theme';

type PalKey = 'answered' | 'marked' | 'markans' | 'seen' | 'unseen';
const PAL: Record<PalKey, { bg: string; fg: string; ring?: string; l: string }> = {
  answered: { bg: ST.success, fg: '#fff', l: 'Answered' },
  marked: { bg: REVIEW, fg: '#fff', l: 'Marked for review' },
  markans: { bg: REVIEW, fg: '#fff', ring: ST.success, l: 'Answered & marked' },
  seen: { bg: ST.dangerSoft, fg: ST.danger, l: 'Not answered' },
  unseen: { bg: T.surface, fg: T.muted, l: 'Not visited' },
};

type Section = { name: string; sectionId: number; from: number; to: number };

// exam-guard violations that all mean "the student left the exam". Deduped into ONE report
// per away-period (see awayRef) so a single Home press doesn't burn several tab switches.
const AWAY_VIOLATIONS: ReadonlySet<ViolationType> = new Set<ViolationType>([
  'APP_BACKGROUNDED',
  'HOME_BUTTON_PRESSED',
  'RECENT_APPS_PRESSED',
  'SPLIT_SCREEN_DETECTED',
]);

/** 🚩 LEGACY KILL-SWITCH — the separate /logTabSwitch call. It is superseded by
 *  recordProctorAction and kept ON only because it is the sole source of the cumulative
 *  count + `allow_test` that force-submits at the tab-switch threshold; recordProctorAction
 *  returns no counts today.
 *  TO REMOVE (once the backend returns `tab_switch_count` on recordProctorAction, as the
 *  SUBJECTIVE version already does): flip this to false to verify, then delete this flag,
 *  `exam.logTab`, `objectiveApi.logTabSwitch`, `ObjTabSwitchDTO` and the tabswitchHost. */
const LEGACY_TAB_SWITCH_API = true;

export const ObjectiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'ObjectiveExam'>>();
  const testId = params.testId;
  const exam = useObjectiveExam(testId);
  // Details are already cached by the Intro (same query key) → this is a cache hit, not a
  // second fetch. Needed here ONLY for the proctoring_events catalog (proctor_event_id).
  const detailsQ = useObjectiveDetails(testId);
  const tone = ORANGE;

  const questions: ObjQuestionVM[] = useMemo(
    () => exam.questionsQ.data?.questions ?? [],
    [exam.questionsQ.data],
  );
  const N = questions.length;
  const title = params.title ?? 'Assessment'; // passed from the Intro (no re-fetch)

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [marked, setMarked] = useState<boolean[]>([]);
  const [visited, setVisited] = useState<boolean[]>([]);
  const [secs, setSecs] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'palette' | 'submit' | 'exit' | null>(null);
  const [viewer, setViewer] = useState<string | null>(null); // full-screen image uri

  const doneRef = useRef(false);
  const seededRef = useRef(false);
  const qAlertedRef = useRef(false); // guard: show the questions-error alert once
  const timerIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitRef = useRef<(type: number, reason?: string) => void>(() => {});
  const ansRef = useRef(answers);
  ansRef.current = answers;
  const markRef = useRef(marked);
  markRef.current = marked;
  // Question indices whose answer is currently SAVED to the server (non-empty). Lets Clear
  // decide whether to also clear it server-side (only if it had been submitted).
  const savedRef = useRef<Set<number>>(new Set());

  // Contiguous sections (questions are server-ordered; a change in section_id starts one).
  const sections = useMemo<Section[]>(() => {
    const out: Section[] = [];
    questions.forEach((q, i) => {
      const last = out[out.length - 1];
      if (last && last.sectionId === q.sectionId) last.to = i;
      else out.push({ name: q.sectionName, sectionId: q.sectionId, from: i, to: i });
    });
    return out;
  }, [questions]);

  // Seed local state once the session's questions arrive (restores resume selections),
  // and start ONE countdown interval. The interval is decoupled from render (functional
  // setSecs + a ref-held submit), so re-renders during the test never reset the clock.
  useEffect(() => {
    if (seededRef.current || N === 0) return;
    seededRef.current = true;
    setAnswers(questions.map((q) => q.selectedIndex));
    // Resume selections are already on the server → they count as "saved" for Clear.
    questions.forEach((q, i) => {
      if (q.selectedIndex != null) savedRef.current.add(i);
    });
    setMarked(Array(N).fill(false));
    const v = Array(N).fill(false);
    v[0] = true;
    setVisited(v);
    // Effective time = min(remaining test duration, time until the deadline `doe`). Even
    // with test time left, the test closes at `doe`, so cap the countdown to whichever is
    // sooner. `doe` is "YYYY-MM-DD HH:mm:ss" (local); Infinity when absent (no cap).
    const remaining = Math.max(0, exam.questionsQ.data?.remainingSec ?? 0);
    const doeMs = params.doe ? new Date(params.doe.replace(' ', 'T')).getTime() : NaN;
    const untilDoe = Number.isFinite(doeMs)
      ? Math.max(0, Math.floor((doeMs - Date.now()) / 1000))
      : Infinity;
    setSecs(Math.min(remaining, untilDoe));
    exam.enterQuestion(questions[0]!.id);
    timerIdRef.current = setInterval(() => {
      setSecs((s) => {
        if (s == null) return s;
        if (s <= 1) {
          if (timerIdRef.current) clearInterval(timerIdRef.current);
          submitRef.current(1, 'Timer expired'); // auto-submit
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, [N, questions, exam, params.doe]);

  // Clear the countdown on unmount.
  useEffect(
    () => () => {
      if (timerIdRef.current) clearInterval(timerIdRef.current);
    },
    [],
  );

  // Save a single question's answer in the background (silent; skipped while offline).
  const saveOne = useCallback(
    (i: number, index: number | null, actionType: number): void => {
      const q = questions[i];
      if (!q) return;
      exam.saveAnswer(exam.buildAnswer(q, index, actionType, markRef.current[i] ?? false));
      // Track server state: a non-empty save marks it saved; an empty save clears it.
      if (index != null) savedRef.current.add(i);
      else savedRef.current.delete(i);
    },
    [questions, exam],
  );

  // Final submission (type: 1 timer · 2 interruption · 3 manual · 4 tab-switch).
  const doSubmit = useCallback(
    async (type: number, reason?: string): Promise<void> => {
      if (doneRef.current) return;
      if (!ensureOnline()) return; // offline → alert; answers stay safe locally
      doneRef.current = true;
      const built: ObjAnswerPayload[] = [];
      questions.forEach((q, i) => {
        if (ansRef.current[i] != null)
          built.push(exam.buildAnswer(q, ansRef.current[i]!, 2, markRef.current[i] ?? false));
      });
      // API 4 rejects an empty answer set — send at least the first question (cleared).
      const payload =
        built.length > 0 ? built : [exam.buildAnswer(questions[0]!, null, type, false)];
      showLoader('Submitting…');
      try {
        const res = await exam.submitMut.mutateAsync({
          submissionType: type,
          answers: payload,
          reason,
        });
        navigation.replace('AssessmentsSubmitted', {
          kind: 'obj',
          answered: res?.submitted_questions_count ?? built.length,
          origin: params.origin,
        });
      } catch (e) {
        doneRef.current = false;
        if (!isOfflineError(e)) showAlert('Could not submit the test. Please try again.');
      } finally {
        hideLoader();
      }
    },
    [questions, exam, navigation, params.origin],
  );
  submitRef.current = doSubmit; // keep the timer/tab-switch handlers on the latest closure

  // Mark visited + start the timing interval whenever the shown question changes.
  useEffect(() => {
    if (!seededRef.current || !questions[idx]) return;
    setVisited((v) => {
      if (v[idx]) return v;
      const n = [...v];
      n[idx] = true;
      return n;
    });
    exam.enterQuestion(questions[idx]!.id);
  }, [idx, questions, exam]);

  // Proctoring: violations come from the exam-guard SDK (not our own AppState). The
  // "left the exam" family below all mean the same thing, so they're DEDUPED into one report
  // per away-period (cleared when the app returns to foreground) — otherwise a single Home
  // press that also raises APP_BACKGROUNDED would burn two tab switches off the threshold.
  //
  // On each away-period we fire BOTH:
  //   1. recordProctorAction  — the new proctoring log (this is the one that stays).
  //   2. logTabSwitch         — 🚩 LEGACY, kept ONLY for its `allow_test` threshold decision;
  //      recordProctorAction returns no counts yet. See LEGACY_TAB_SWITCH_API below.
  //
  // `tabRef` holds the latest closure so the stable `onViolation` (passed to the guard on
  // mount) always calls current state.
  const awayRef = useRef(false);
  const tabRef = useRef<() => void>(() => {});
  tabRef.current = () => {
    if (doneRef.current || awayRef.current) return;
    awayRef.current = true;
    // 1. Proctoring log. proctor_event_id is resolved from the details catalog by event_code
    //    — never hardcoded (seed ids differ per environment). No catalog entry ⇒ skip the
    //    report rather than send an invalid id (the call would 400).
    const eventId = detailsQ.data?.proctorEventIds[OBJ_PROCTOR_EVENT_CODE.tab_switch];
    if (eventId != null) exam.recordProctor('tab_switch', eventId);
    // 2. 🚩 LEGACY threshold source.
    if (LEGACY_TAB_SWITCH_API) {
      void exam.logTab().then((res) => {
        if (res && res.allow_test === 0) submitRef.current(4, 'Tab-switch limit exceeded');
      });
    }
  };
  const onViolation = useCallback((v: Violation) => {
    if (AWAY_VIOLATIONS.has(v.type)) tabRef.current();
    // Everything else the SDK detects (screenshot, screen-record, VPN, external display,
    // AI apps, USB debug…) is NOT reportable yet — recordProctorAction's `action` enum only
    // accepts tab_switch / full_screen. See the BACKEND TODO on ObjProctorAction.
  }, []);

  // Clear the away-period dedup once the student is back, so the NEXT switch reports again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') awayRef.current = false;
    });
    return () => sub.remove();
  }, []);

  // ⚠️ PLATFORM: Android-only — hardware/gesture back. Mirror the in-app back button: if a
  // bottom sheet is open, close it; otherwise open the exit-warning sheet (never leave the
  // test silently). iOS has no hardware back; its swipe-back is disabled on this route
  // (routes.tsx gestureEnabled:false) so the test can't be swiped away either.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (doneRef.current) return false; // already submitting/leaving → let it proceed
      if (sheet) {
        setSheet(null);
        return true;
      }
      setSheet('exit');
      return true;
    });
    return () => sub.remove();
  }, [sheet]);

  // ANY open-session error (closed / no access / attempts / offline) is terminal → show
  // the backend/offline message and close the page on OK. No inline "something went wrong".
  const qErr = exam.questionsQ.isError;
  const qErrObj = exam.questionsQ.error;
  useEffect(() => {
    if (!qErr || qAlertedRef.current) return;
    qAlertedRef.current = true;
    showAlert(objErrorMessage(qErrObj), () => navigation.goBack());
  }, [qErr, qErrObj, navigation]);

  // ── loading / error gates (all hooks are above) ── both show the loader; on error the
  // alert above closes the page.
  if (!exam.questionsQ.data || secs == null || exam.questionsQ.isError) {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top + 12 }} />
        <Loader />
      </View>
    );
  }

  const lowTime = secs <= 30;
  const answeredCount = answers.filter((a) => a != null).length;
  const markedCount = marked.filter(Boolean).length;
  const notAnswered = N - answeredCount;

  // Selecting only updates LOCAL state — it's persisted when the student LEAVES the question
  // (Save & Next / Prev / palette), and the final submit re-sends everything.
  const pick = (oi: number): void =>
    setAnswers((a) => {
      const n = [...a];
      n[idx] = oi;
      return n;
    });
  // Clearing updates local state AND, if this answer was already submitted to the server,
  // clears it there too (question_option_id: []). A pick that was never saved → local only.
  const clearResp = (): void => {
    setAnswers((a) => {
      const n = [...a];
      n[idx] = null;
      return n;
    });
    if (savedRef.current.has(idx)) saveOne(idx, null, 3);
  };
  const toggleMark = (): void =>
    setMarked((m) => {
      const n = [...m];
      n[idx] = !n[idx];
      return n;
    });
  // Persist the CURRENT question's answer, then move. action_type: 1 Next · 4 Prev · 3 nav.
  const goq = (i: number, actionType = 3): void => {
    saveOne(idx, ansRef.current[idx] ?? null, actionType);
    setIdx(Math.max(0, Math.min(N - 1, i)));
    setSheet(null);
  };

  const q = questions[idx]!;
  const sec = sections.find((s) => idx >= s.from && idx <= s.to);
  const palState = (i: number): PalKey => {
    if (marked[i] && answers[i] != null) return 'markans';
    if (marked[i]) return 'marked';
    if (answers[i] != null) return 'answered';
    if (visited[i]) return 'seen';
    return 'unseen';
  };

  return (
    // Exam-guard: engages screenshot-block + kiosk on mount, stops on unmount, and streams
    // violations. `onViolation` (APP_BACKGROUNDED) drives the tab-switch API above.
    <ExamSessionGuard examId={String(testId)} candidateId={String(testId)} config={{ onViolation }}>
      <View style={styles.screen}>
        {/* top bar */}
        <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
          <View style={styles.topRow}>
            <Touchable
              accessibilityLabel="Exit"
              onPress={() => setSheet('exit')}
              style={styles.iconBtn}
            >
              <Icon.chevronLeft size={16} color={T.muted} />
            </Touchable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.topSub}>
                {sec ? sec.name : ''} · Q{idx + 1}/{N}
              </Text>
            </View>
            <View style={[styles.timer, lowTime ? { backgroundColor: ST.dangerSoft } : null]}>
              <Icon.clock size={12} color={lowTime ? ST.danger : T.muted} />
              <Text style={[styles.timerText, { color: lowTime ? ST.danger : T.ink }]}>
                {clockOf(secs)}
              </Text>
            </View>
            <Touchable
              accessibilityLabel="Palette"
              onPress={() => setSheet('palette')}
              style={styles.iconBtn}
            >
              <Icon.grid size={15} color={T.muted} />
            </Touchable>
          </View>
          <View style={styles.progRow}>
            <Text style={styles.progText}>
              {answeredCount}/{N} ANSWERED
            </Text>
            <View style={{ flex: 1 }}>
              <Bar
                value={(answeredCount / N) * 100}
                color={tone.solid}
                height={5}
                track={T.surfaceAlt}
              />
            </View>
          </View>
        </View>

        {/* question */}
        <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
          <View style={styles.qHead}>
            <View style={[styles.qNum, { backgroundColor: tone.soft }]}>
              <Text style={[styles.qNumText, { color: tone.ink }]}>{idx + 1}</Text>
            </View>
            <Text style={styles.qMeta}>
              {q.sectionName} · +{q.marks}
              {q.negativeMarks ? ` / −${Math.abs(q.negativeMarks)}` : ''}
            </Text>
            {marked[idx] ? (
              <View style={styles.markedPill}>
                <Icon.flag size={11} color={REVIEW} />
                <Text style={styles.markedPillText}>Marked</Text>
              </View>
            ) : null}
          </View>
          {/* question text — HTML/LaTeX via RichText, plain <Text> otherwise */}
          {isRichContent(q.text) ? (
            <View style={styles.qTextRich}>
              <RichText value={q.text} fontSize={16} />
            </View>
          ) : (
            <Text style={styles.qText}>{q.text}</Text>
          )}
          {/* question image (below the question) — tap to view full-screen */}
          {q.image ? (
            <Touchable
              accessibilityLabel="View question image"
              onPress={() => setViewer(q.image)}
              style={styles.qImageWrap}
            >
              <Image source={{ uri: q.image }} style={styles.qImage} resizeMode="contain" />
            </Touchable>
          ) : null}
          <View style={{ gap: 10 }}>
            {q.options.map((opt, k) => {
              const on = answers[idx] === k;
              return (
                <Touchable
                  key={opt.id}
                  accessibilityLabel={opt.text}
                  onPress={() => pick(k)}
                  style={[
                    styles.opt,
                    {
                      borderColor: on ? tone.solid : T.line,
                      backgroundColor: on ? tone.soft : T.surface,
                    },
                  ]}
                >
                  <View
                    style={[styles.optLetter, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}
                  >
                    <Text
                      style={[styles.optLetterText, { color: on ? inkOn(tone.solid) : T.muted }]}
                    >
                      {String.fromCharCode(65 + k)}
                    </Text>
                  </View>
                  <View style={styles.optBody}>
                    {isRichContent(opt.text) ? (
                      <RichText value={opt.text} />
                    ) : (
                      <Text style={styles.optText}>{opt.text}</Text>
                    )}
                  </View>
                  {/* option image (to the right) — tap to view full-screen */}
                  {opt.image ? (
                    <Touchable
                      accessibilityLabel="View option image"
                      onPress={() => setViewer(opt.image)}
                      style={styles.optThumbWrap}
                    >
                      <Image
                        source={{ uri: opt.image }}
                        style={styles.optThumb}
                        resizeMode="cover"
                      />
                    </Touchable>
                  ) : null}
                </Touchable>
              );
            })}
          </View>
          <View style={styles.qActions}>
            <Touchable
              accessibilityLabel="Mark for review"
              onPress={toggleMark}
              style={[
                styles.qActionBtn,
                {
                  borderColor: marked[idx] ? REVIEW : T.line,
                  backgroundColor: marked[idx] ? `${REVIEW}14` : T.surface,
                },
              ]}
            >
              <Icon.flag size={13} color={marked[idx] ? REVIEW : T.muted} />
              <Text style={[styles.qActionText, { color: marked[idx] ? REVIEW : T.muted }]}>
                {marked[idx] ? 'Unmark' : 'Mark for review'}
              </Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Clear response"
              onPress={() => {
                if (answers[idx] != null) clearResp();
              }}
              style={[
                styles.qActionBtn,
                {
                  borderColor: T.line,
                  backgroundColor: T.surface,
                  opacity: answers[idx] == null ? 0.5 : 1,
                },
              ]}
            >
              <Text style={[styles.qActionText, { color: T.muted }]}>Clear response</Text>
            </Touchable>
          </View>
        </ScrollView>

        {/* nav bar */}
        <View style={[styles.navBar, { paddingBottom: insets.bottom + 12 }]}>
          <Touchable
            accessibilityLabel="Previous"
            onPress={() => {
              if (idx > 0) goq(idx - 1, 4);
            }}
            style={[styles.prevBtn, { opacity: idx === 0 ? 0.4 : 1 }]}
          >
            <Icon.chevronLeft size={15} color={T.ink} />
            <Text style={styles.prevText}>Prev</Text>
          </Touchable>
          {idx < N - 1 ? (
            <PrimaryButton
              label="Save & Next"
              bg={tone.solid}
              height={46}
              fontSize={14.5}
              style={{ flex: 1 }}
              trailing={<Icon.chevronRight size={15} color={inkOn(tone.solid)} />}
              onPress={() => goq(idx + 1, 1)}
            />
          ) : (
            <PrimaryButton
              label="Submit test"
              bg={tone.solid}
              height={46}
              fontSize={14.5}
              style={{ flex: 1 }}
              trailing={<Icon.check size={14} color={inkOn(tone.solid)} />}
              onPress={() => setSheet('submit')}
            />
          )}
        </View>

        {/* ── palette sheet ── */}
        {sheet === 'palette' ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSheet(null)}
              style={styles.backdrop}
            >
              <View />
            </Touchable>
            <View style={[styles.sheet, { maxHeight: '82%' }]}>
              <View style={styles.grabber} />
              <View style={styles.sheetHead}>
                <Text style={styles.sheetTitle}>Question palette</Text>
                <Touchable
                  accessibilityLabel="Close"
                  onPress={() => setSheet(null)}
                  style={styles.iconBtn}
                >
                  <Icon.x size={15} color={T.muted} />
                </Touchable>
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: ST.success }]} />
                  <Text style={styles.legendText}>{answeredCount}</Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      {
                        backgroundColor: ST.dangerSoft,
                        borderWidth: 1,
                        borderColor: `${ST.danger}55`,
                      },
                    ]}
                  />
                  <Text style={styles.legendText}>{notAnswered}</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: REVIEW }]} />
                  <Text style={styles.legendText}>{markedCount}</Text>
                </View>
              </View>
              <ScrollView
                contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 18 }}
              >
                {sections.map((s) => {
                  const total = s.to - s.from + 1;
                  const ans = questions
                    .slice(s.from, s.to + 1)
                    .filter((_, j) => answers[s.from + j] != null).length;
                  return (
                    <View key={`${s.name}-${s.from}`} style={{ marginBottom: 16 }}>
                      <View style={styles.palSecHead}>
                        <Text style={styles.palSecName}>{s.name}</Text>
                        <Text
                          style={[
                            styles.palSecCount,
                            { color: ans === total ? ST.success : T.mutedSoft },
                          ]}
                        >
                          {ans}/{total}
                        </Text>
                      </View>
                      <View style={styles.palGrid}>
                        {questions.slice(s.from, s.to + 1).map((_, j) => {
                          const i = s.from + j;
                          const st = palState(i);
                          const p = PAL[st];
                          const cur = i === idx;
                          return (
                            <Touchable
                              key={i}
                              accessibilityLabel={`Question ${i + 1}`}
                              onPress={() => goq(i)}
                              style={[
                                styles.palCell,
                                {
                                  backgroundColor: p.bg,
                                  borderWidth: cur || st === 'unseen' ? (cur ? 2 : 1) : 0,
                                  // Use the ring colour for borderColor too: on Android the
                                  // shorthand borderColor overrides a per-side borderBottomColor,
                                  // which made the green "answered & marked" ring render grey.
                                  borderColor: cur ? tone.solid : (p.ring ?? T.line),
                                },
                                p.ring ? { borderBottomWidth: 3, borderBottomColor: p.ring } : null,
                              ]}
                            >
                              <Text style={[styles.palCellText, { color: p.fg }]}>{i + 1}</Text>
                            </Touchable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
                <View style={styles.legendList}>
                  {(['answered', 'seen', 'marked', 'markans', 'unseen'] as PalKey[]).map((k) => (
                    <View key={k} style={styles.legendRowItem}>
                      <View
                        style={[
                          styles.legendSwatch,
                          {
                            backgroundColor: PAL[k].bg,
                            borderWidth: k === 'unseen' || k === 'seen' ? 1 : 0,
                            // Ring colour on borderColor too, so the green "answered & marked"
                            // ring isn't overridden to grey by the shorthand on Android.
                            borderColor: k === 'seen' ? `${ST.danger}55` : (PAL[k].ring ?? T.line),
                          },
                          PAL[k].ring
                            ? { borderBottomWidth: 3, borderBottomColor: PAL[k].ring }
                            : null,
                        ]}
                      />
                      <Text style={styles.legendItemText}>{PAL[k].l}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </>
        ) : null}

        {/* ── submit confirm ── */}
        {sheet === 'submit' ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSheet(null)}
              style={styles.backdrop}
            >
              <View />
            </Touchable>
            <View
              style={[styles.sheet, { paddingHorizontal: 20, paddingBottom: insets.bottom + 22 }]}
            >
              <View style={[styles.grabber, { marginBottom: 14 }]} />
              <Text style={styles.confirmTitle}>Submit your test?</Text>
              <Text style={styles.confirmSub}>You can&apos;t change answers after submitting.</Text>
              <View style={styles.statGrid}>
                {[
                  { v: answeredCount, l: 'answered', c: ST.success },
                  { v: notAnswered, l: 'unanswered', c: ST.danger },
                  { v: markedCount, l: 'marked', c: REVIEW },
                ].map((s) => (
                  <View key={s.l} style={styles.statCell}>
                    <Text style={[styles.statVal, { color: s.c }]}>{s.v}</Text>
                    <Text style={styles.statLabel}>{s.l}</Text>
                  </View>
                ))}
              </View>
              {notAnswered > 0 ? (
                <View style={styles.warnRow}>
                  <Icon.bell size={14} color={ST.warning} />
                  <Text style={styles.warnText}>
                    {notAnswered} unanswered {notAnswered === 1 ? 'question' : 'questions'}.
                  </Text>
                </View>
              ) : null}
              <View style={styles.confirmActions}>
                <Touchable
                  accessibilityLabel="Keep working"
                  onPress={() => setSheet(null)}
                  style={styles.ghostBtn}
                >
                  <Text style={styles.ghostText}>Keep working</Text>
                </Touchable>
                <PrimaryButton
                  label="Submit now"
                  bg={tone.solid}
                  height={46}
                  fontSize={13.5}
                  style={{ flex: 1 }}
                  onPress={() => {
                    setSheet(null);
                    void doSubmit(3);
                  }}
                />
              </View>
            </View>
          </>
        ) : null}

        {/* ── exit confirm ── */}
        {sheet === 'exit' ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSheet(null)}
              style={styles.backdrop}
            >
              <View />
            </Touchable>
            <View
              style={[styles.sheet, { paddingHorizontal: 20, paddingBottom: insets.bottom + 22 }]}
            >
              <View style={[styles.grabber, { marginBottom: 14 }]} />
              <View style={[styles.exitIcon, { backgroundColor: ST.dangerSoft }]}>
                <Icon.x size={20} color={ST.danger} />
              </View>
              <Text style={styles.confirmTitle}>Leave the test?</Text>
              <Text style={styles.confirmSub}>
                The timer keeps running while you&apos;re away. You can come back and continue until
                it ends.
              </Text>
              <View style={{ gap: 9, marginTop: 18 }}>
                <Touchable
                  accessibilityLabel="Leave test"
                  onPress={() => navigation.goBack()}
                  style={styles.leaveBtn}
                >
                  <Text style={styles.leaveText}>Leave test</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Keep working"
                  onPress={() => setSheet(null)}
                  style={styles.keepBtn}
                >
                  <Text style={styles.keepText}>Keep working</Text>
                </Touchable>
              </View>
            </View>
          </>
        ) : null}

        {/* full-screen image viewer (above the sheets) */}
        {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
      </View>
      <ViolationBanner />
    </ExamSessionGuard>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg, position: 'relative' },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9 },
  progText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },
  qBody: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  qHead: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12, flexWrap: 'wrap' },
  qNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  qMeta: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  markedPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${REVIEW}14`,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 5,
  },
  markedPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: REVIEW,
    textTransform: 'uppercase',
  },
  qText: {
    fontSize: 16,
    color: T.ink,
    lineHeight: 24,
    marginBottom: 18,
    fontFamily: FONTS.sansMedium,
  },
  qTextRich: { marginBottom: 18 },
  qImageWrap: {
    marginBottom: 18,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  qImage: { width: '100%', height: 200 },
  opt: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetterText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optBody: { flex: 1, paddingTop: 2 },
  optText: { fontSize: 14.5, color: T.ink, lineHeight: 21 },
  optThumbWrap: { marginLeft: 4 },
  optThumb: { width: 46, height: 46, borderRadius: 8, backgroundColor: T.surfaceAlt },
  qActions: { flexDirection: 'row', gap: 9, marginTop: 18 },
  qActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  qActionText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  navBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  prevText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18,16,14,0.5)',
    zIndex: 60,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  legendRow: {
    flexDirection: 'row',
    gap: 13,
    paddingHorizontal: 18,
    paddingBottom: 10,
    flexWrap: 'wrap',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 12, height: 12, borderRadius: 4 },
  legendText: { fontSize: 11, color: T.muted },
  palSecHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  palSecName: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  palSecCount: { fontSize: 10, fontFamily: FONTS.monoBold },
  palGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  palCell: {
    width: '14.2%',
    height: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  palCellText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  legendList: { paddingTop: 12, borderTopWidth: 1, borderTopColor: T.line, gap: 8 },
  legendRowItem: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  legendSwatch: { width: 16, height: 16, borderRadius: 5 },
  legendItemText: { fontSize: 11.5, color: T.muted },
  confirmTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  confirmSub: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 19 },
  statGrid: { flexDirection: 'row', gap: 9, marginVertical: 16 },
  statCell: {
    flex: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  statVal: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink },
  statLabel: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  warnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: `${ST.warning}12`,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  warnText: { fontSize: 12, color: ST.warning },
  confirmActions: { flexDirection: 'row', gap: 9 },
  ghostBtn: {
    flex: 1,
    height: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  exitIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  leaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#fff' },
  keepBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
