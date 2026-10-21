// Objective exam runner — 1:1 with the prototype's ObjectiveExam, wired to the
// objective test APIs. Timed (server remaining_test_duration), sectioned MCQ with a
// question palette, mark-for-review, per-answer save, and submit/exit confirm sheets.
// Tab-switch / app-background is logged; exceeding the threshold force-submits.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ExamSessionGuard,
  requestExamAdmin,
  ViolationBanner,
  type LockdownLostReason,
  type Violation,
  type ViolationType,
} from 'react-native-exam-guard';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';
import {
  ExamCallOverlay,
  GuidedAccessExamMarker,
  GuidedAccessGuide,
  Loader,
  Skeleton,
  Touchable,
  type ExamCallPhase,
  type FacultyEndedVariant,
} from '@core/components';
import { useExamPermissionWatch, useKeepScreenAwake, type ExamPermission } from '@core/hooks';
import { useRealtimeSubscription } from '@core/realtime';
import {
  ensureOnline,
  hideLoader,
  isOnline,
  logger,
  showAlert,
  showLoader,
  showToast,
} from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import { Bar, PrimaryButton } from '../components';
import { isAlreadyFinalised, objErrorMessage, useObjectiveExam } from '../hooks/useObjectiveTest';
import {
  appendObjProctorLog,
  isPolledViolation,
  labelForViolation,
  safeViolationMeta,
} from '../proctorLog';
import {
  PROCTOR_AUTO_SUBMIT,
  PROCTOR_DETAIL,
  PROCTOR_MONITORING_STARTED,
  VIOLATION_PROCTOR,
  type ObjProctorReport,
} from '../services/objectiveApi';
import { ImageViewer, isRichContent, RichText } from '../RichContent';
import { Icon } from '../Icons';
import {
  ObjSubmissionType,
  type AssessmentsStackParamList,
  type ObjAnswerPayload,
  type ObjQuestionVM,
  type ObjSubmissionTypeValue,
} from '../types';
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

/** Activity-type id for objective/MCQ — the backend maps it to the Centrifugo namespace and
 *  builds the channel (we never format channel strings). See REALTIME.md. */
const OBJECTIVE_FEATURE_ID = 1;
// When true, confirming "Leave test" fires a background submitObjectiveTest (interruption, type 2)
// before going back. Currently DISABLED for testing.
const SUBMIT_ON_LEAVE = false;
/** One proctor report per event_code per this window, so a chatty detector (screen-record,
 *  VPN, overlay…) can't flood the API. The away-family has its own per-away-period dedupe. */
const PROCTOR_THROTTLE_MS = 10_000;
/** How long a kiosk pin-prompt may excuse ONE backgrounding before the token goes stale. */
const PROMPT_GRACE_MS = 4000;

/** Seconds from now until a "YYYY-MM-DD HH:mm:ss" (local) deadline; Infinity when absent
 *  or unparseable (no cap). */
const secondsUntil = (doe?: string | null): number => {
  const ms = doe ? new Date(doe.replace(' ', 'T')).getTime() : NaN;
  return Number.isFinite(ms) ? Math.max(0, Math.floor((ms - Date.now()) / 1000)) : Infinity;
};

export const ObjectiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'ObjectiveExam'>>();
  const testId = params.testId;
  const exam = useObjectiveExam(testId);
  // Test config (proctoring flags + proctor-event catalog + attempts) handed forward from the Intro
  // via route params — so we do NOT re-hit getObjectiveTestDetails here. That endpoint is an
  // attempt-counting "session open", and a 2nd call sometimes 409s ("Multiple attempts to open
  // test"). The Intro already fetched + gated on it, so it's guaranteed present for a real test.
  const details = params.details;
  const tone = ORANGE;

  // Screen stays ON for the whole exam — a student reading a long question must never have
  // the display dim/lock mid-answer. Released on unmount (submit / exit) → normal auto-lock.
  useKeepScreenAwake(true, 'objective-exam');

  const questions: ObjQuestionVM[] = useMemo(
    () => exam.questionsQ.data?.questions ?? [],
    [exam.questionsQ.data],
  );
  const N = questions.length;
  // Normally passed from the Intro (already fetched, so it paints instantly). If it wasn't,
  // fall back to the details query rather than sitting on a placeholder word forever — and
  // shimmer until one of them has a real title.
  const title = params.title ?? details?.title ?? '';

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [marked, setMarked] = useState<boolean[]>([]);
  const [visited, setVisited] = useState<boolean[]>([]);
  const [secs, setSecs] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'palette' | 'submit' | 'exit' | null>(null);
  const [viewer, setViewer] = useState<string | null>(null); // full-screen image uri
  // Faculty PAUSED the test over realtime — the countdown freezes and an overlay blocks the UI.
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  // Live countdown mirrored to a ref so the realtime `exam.paused` handler can read the current
  // remaining time without a stale closure (used to decide whether to honour a pause).
  const secsRef = useRef<number | null>(null);
  secsRef.current = secs;
  // Live while the exam is running — gates the realtime subscriptions (they're released the
  // moment we start submitting, so a late exam.* event can't act on a finished test).
  const [live, setLive] = useState(true);

  const doneRef = useRef(false);
  const seededRef = useRef(false);
  const qAlertedRef = useRef(false); // guard: show the questions-error alert once
  const timerIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitRef = useRef<(type: ObjSubmissionTypeValue, reason?: string) => void>(() => {});
  // Proctoring report sink — assigned in the proctoring block below (declared here so the
  // countdown/auto-submit paths above can call it).
  const reportRef = useRef<(rep: ObjProctorReport, detail?: string) => void>(() => {});
  const ansRef = useRef(answers);
  ansRef.current = answers;
  const markRef = useRef(marked);
  markRef.current = marked;
  // Current question index via ref — lets doSubmit persist the question you submit FROM (last
  // question / wherever a timer/faculty submit lands) without a stale closure.
  const idxRef = useRef(idx);
  idxRef.current = idx;
  // Question indices whose answer is currently SAVED to the server (non-empty). Lets Clear
  // decide whether to also clear it server-side (only if it had been submitted).
  const savedRef = useRef<Set<number>>(new Set());
  // The test's end-time deadline (`doe`). Faculty can move it (exam.resumed → new_doe), so it
  // lives in a ref and every countdown value is capped against it.
  const doeRef = useRef<string | null>(params.doe ?? null);
  // Effective time = min(test time left, time until `doe`). Even with test time left the test
  // closes at `doe`, so every value we adopt — seed, extend, faculty time_updated, reconcile —
  // goes through here.
  const capToDoe = useCallback(
    (s: number): number => Math.max(0, Math.min(s, secondsUntil(doeRef.current))),
    [],
  );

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
    setSecs(capToDoe(Math.max(0, exam.questionsQ.data?.remainingSec ?? 0)));
    exam.enterQuestion(questions[0]!.id);
    timerIdRef.current = setInterval(() => {
      // Faculty paused the test → hold the countdown where it is (the tick still runs so the
      // clock resumes instantly, without re-creating the interval).
      if (pausedRef.current) return;
      setSecs((s) => {
        if (s == null) return s;
        if (s <= 1) {
          if (timerIdRef.current) clearInterval(timerIdRef.current);
          reportRef.current(PROCTOR_AUTO_SUBMIT, PROCTOR_DETAIL.timerExpired);
          submitRef.current(ObjSubmissionType.timerExpired, 'Timer expired'); // auto-submit
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, [N, questions, exam, capToDoe]);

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

  // Persist the CURRENT question wherever the student might be about to lose it. Selecting an
  // option only updates local state (see `pick`) — it reaches the server when they LEAVE the
  // question. So tapping a push notification, or the app being killed in the background, threw
  // away the selection on the question they were looking at: on resume the server had nothing
  // for it and the option came back blank (reported from QA). The same save also reports the
  // time spent, which the backend needs to compute the remaining duration on resume.
  //
  // Held in a ref because it's called from an unmount cleanup and an AppState listener, both of
  // which would otherwise capture a stale `idx`/`answers`.
  const saveCurrentRef = useRef<() => void>(() => {});
  saveCurrentRef.current = (): void => {
    if (doneRef.current || !seededRef.current) return; // submitting/submitted — nothing to keep
    saveOne(idxRef.current, ansRef.current[idxRef.current] ?? null, 3);
  };
  // Leaving the screen for ANY reason (notification tap, back, a deep link that replaces the
  // stack). Fire-and-forget: the request still completes after we unmount.
  useEffect(() => () => saveCurrentRef.current(), []);

  // Final submission — see ObjSubmissionType (5 = faculty ended / force-submitted us).
  // `facultyEnded` marks the realtime-driven paths (exam.ended / force_submit / student_removed):
  // there the faculty backend has ALREADY finalized the attempt, so our submit is best-effort
  // (it only catches answers this device hadn't saved yet) and a rejection is NOT a user-facing
  // failure — verified on device, it comes back 409 "Test is already submitted!". Leaving the
  // student stuck in a dead exam behind a "please try again" alert would be wrong, so these
  // paths always land on the Submitted screen.
  const doSubmit = useCallback(
    async (
      type: ObjSubmissionTypeValue,
      reason?: string,
      opts?: { facultyEnded?: boolean; endedVariant?: FacultyEndedVariant },
    ): Promise<void> => {
      if (doneRef.current) return;
      if (!ensureOnline()) return; // offline → alert; answers stay safe locally
      doneRef.current = true;
      // Diagnostic: which use-case triggered this submit (type 1 timer · 2 interruption · 3 manual ·
      // 4 tab-switch · 5 faculty). Grep "[SEB][objective] SUBMIT" to confirm the reopen auto-submit.
      logger.info(
        `[SEB][objective] SUBMIT type=${type} reason="${reason ?? ''}" ` +
          `tabCount=${tabCountRef.current} doe=${doeRef.current ?? ''}`,
      );
      setLive(false); // release the realtime channels — the test is finishing
      // Persist the CURRENT question before finalising — mirrors what nav (goq) does on every move,
      // so the question you submit FROM (the last question, or wherever a timer/faculty submit lands)
      // still gets its per-question status write (submitObjectiveQuestionAnswer). Without this, an
      // unanswered last question is never reported: it never triggers a nav-away save, and the final
      // payload below drops null answers.
      saveOne(idxRef.current, ansRef.current[idxRef.current] ?? null, 3);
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
          title,
          testId,
          endedByFaculty: opts?.endedVariant,
        });
      } catch (e) {
        // The attempt is already final on the server — the student submitted it from WEB while
        // this device still had it open, or the deadline closed it. Retrying can never succeed,
        // so land on the Submitted screen rather than looping the "please try again" alert.
        // Staying here also kept the exam guard mounted, so the phone never UNPINNED and back
        // just reopened the exam (reported from QA).
        if (isAlreadyFinalised(e)) {
          showToast('This test was already submitted.');
          navigation.replace('AssessmentsSubmitted', {
            kind: 'obj',
            answered: built.length,
            origin: params.origin,
            title,
            testId,
          });
          return;
        }
        // Faculty already closed this attempt server-side → the exam is over either way.
        if (opts?.facultyEnded) {
          navigation.replace('AssessmentsSubmitted', {
            kind: 'obj',
            answered: built.length,
            origin: params.origin,
            title,
            testId,
            endedByFaculty: opts?.endedVariant,
          });
          return;
        }
        doneRef.current = false;
        setLive(true); // still in the test → keep listening for faculty events
        if (!isOfflineError(e)) showAlert('Could not submit the test. Please try again.');
      } finally {
        hideLoader();
      }
    },
    [questions, exam, navigation, params.origin, title, testId, saveOne],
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

  // ── Proctoring ───────────────────────────────────────────────────────────────
  // Violations come from the exam-guard SDK (not our own AppState) and are reported through
  // recordProctorAction, mapped onto the backend's `proctoring_events` catalog by
  // VIOLATION_PROCTOR. proctor_event_id is resolved from the details catalog BY event_code —
  // never hardcoded (seed ids differ per environment). No catalog entry ⇒ skip the report
  // rather than send an invalid id (the call would 400).
  //
  // `reportRef` holds the latest closure so the stable `onViolation` (passed to the guard on
  // mount) always sees current state.
  // `detail` (→ `extra_details`) is the canonical token saying WHICH detection/reason this was:
  // rep.detail by default (the ViolationType name), overridden where only the caller knows it —
  // the auto-submit REASON, the revoked permission. Without it every device detection and every
  // auto-submit path is an indistinguishable `warningIssued` / `autoSubmitTriggered` row.
  const lastReportRef = useRef<Map<string, number>>(new Map());
  reportRef.current = (rep, detail) => {
    if (doneRef.current) return;
    // While faculty-PAUSED, proctoring is fully suspended (see exam.paused): no proctor-API updates,
    // so the student can background / switch / take a call without any of it being logged or counted.
    if (pausedRef.current) return;
    const eventId = details?.proctorEventIds[rep.eventCode];
    if (eventId == null) {
      // Used to be a silent return. A test whose catalog is missing a code (e.g. `tabHidden`)
      // drops those reports entirely while the LOCAL tab-switch count keeps rising — so the
      // attempt can auto-submit with no tab_switch anywhere in the server log. Log it loudly
      // (warn reaches Datadog; info doesn't) so that case is never invisible again.
      logger.warn(
        `[SEB][objective] no proctor_event_id for "${rep.eventCode}" — event NOT reported ` +
          `(action=${rep.action} detail=${detail ?? rep.detail ?? '-'} test=${testId})`,
      );
      return;
    }
    // Throttle per event_code so a chatty detector can't flood the API. NOTE: the API therefore
    // keeps at most one event per code per window — the UNTHROTTLED record is the Datadog action
    // fired in onViolation, which is the one to read when diagnosing an attempt.
    const now = Date.now();
    const last = lastReportRef.current.get(rep.eventCode) ?? 0;
    if (now - last < PROCTOR_THROTTLE_MS) return;
    lastReportRef.current.set(rep.eventCode, now);
    exam.recordProctor(rep.action, eventId, detail ?? rep.detail);
  };

  // "Student left the exam" — the AWAY_VIOLATIONS family all mean the same thing, so they're
  // DEDUPED into one report per away-period (cleared when the app returns to foreground);
  // otherwise a single Home press that also raises APP_BACKGROUNDED would burn two tab
  // switches off the threshold.
  //
  // The threshold is enforced LOCALLY against proctoring.tab_switch_threshold from the details
  // API: recordProctorAction returns no counts, and the old /logTabSwitch (which supplied the
  // server's `allow_test`) was removed — it 401'd on every call and logged nothing useful.
  // threshold <= 0 ⇒ unlimited. NOTE: this count is per screen-mount, so it resets if the app
  // is killed and the exam resumed — the server count did not. Prefer a server count again if
  // recordProctorAction ever returns `tab_switch_count` (as the SUBJECTIVE version does).
  const awayRef = useRef(false);
  const tabCountRef = useRef(0);
  // Kiosk-prompt grace (Android only). The kiosk-engage "Screen pinning → Got it" prompt briefly
  // backgrounds the app — a self-inflicted APP_BACKGROUNDED that would otherwise burn a
  // tab-switch (with threshold 2, the re-pin prompt double-counted one real switch and
  // auto-submitted on re-entry).
  //
  // ONE-SHOT, not a time window. A prompt excuses exactly ONE away event; the next one counts
  // normally. A window doesn't work here: KioskGuard re-asserts every 500ms and re-prompts every
  // 5s (ENGAGE_COOLDOWN_MS), so a student who declined pinning is prompted continuously — a 2.5s
  // window after each prompt left the detector blind half the time, and the earlier version
  // (disarm on EVERY foreground return) left it blind essentially always, which is what QA hit:
  // pressing home raised no violation at all.
  //
  // `PROMPT_GRACE_MS` only bounds a STALE token — if a prompt somehow raises no backgrounding,
  // the excuse expires instead of silently swallowing a genuine switch minutes later.
  // iOS never raises this prompt, so the token is never set and counting is always armed.
  const promptGraceAtRef = useRef(0);
  // Passed to the guard, which captures its config ONCE on mount — so this has to be stable.
  const onKioskPrompt = useCallback(() => {
    promptGraceAtRef.current = Date.now();
  }, []);
  // Latest tabMonitored for the stable `onViolation` (passed to the guard on mount).
  const monitoredRef = useRef(true);
  monitoredRef.current = details?.proctoring.tabMonitored ?? true;
  /** Can the student leave and come back? `attempts` is the total opens allowed and
   *  `opened_count` how many are used. The CURRENT session is one open — but details are
   *  usually fetched on the Intro, BEFORE the open is recorded, so `opened_count` can still
   *  read 0 here. Counting it as at least 1 makes the maths right either way:
   *    attempts 1, opened 0 or 1 → 0 left → leaving ends the attempt
   *    attempts 2, opened 1      → 1 left → they can return
   *  Defaults to NOT re-enterable while details load, so we never over-promise. */
  const canReenter = details != null && details.attempts - Math.max(details.openedCount, 1) > 0;
  const tabRef = useRef<(v: ViolationType) => void>(() => {});
  tabRef.current = (type) => {
    if (doneRef.current || awayRef.current || pausedRef.current) return;
    // Consume the one-shot pin-prompt grace: this away is the one the prompt caused, so ignore
    // it — and clear the token, so the student's NEXT leave is counted even while the guard
    // keeps re-prompting.
    if (promptGraceAtRef.current && Date.now() - promptGraceAtRef.current < PROMPT_GRACE_MS) {
      promptGraceAtRef.current = 0;
      logger.info(`[SEB][objective] away ignored — kiosk pin-prompt grace (one-shot) [${type}]`);
      return;
    }
    promptGraceAtRef.current = 0; // expired token — never let it excuse a later switch
    awayRef.current = true;
    reportRef.current(VIOLATION_PROCTOR[type]);
    const threshold = details?.proctoring.tabSwitchThreshold ?? 0;
    tabCountRef.current += 1;
    appendObjProctorLog(testId, `Left the app #${tabCountRef.current}`); // proctoring log
    logger.info(
      `[SEB][objective] tab-away #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)') +
        ` [${type}]`,
    );
    // The COUNT is what decides the auto-submit, and it exists nowhere else: the proctor API
    // returns no counts for objective, so this is the only record of how close the student was
    // to the limit.
    datadog.rum.addAction('proctor_tab_away', {
      type,
      count: tabCountRef.current,
      threshold,
      test_id: testId,
    });
    // `tab_switch_threshold` = the number of switches ALLOWED (matches the web app). So the student
    // gets `threshold` free switches and the auto-submit fires on the NEXT one (count > threshold),
    // i.e. threshold 2 → allow 2, submit on the 3rd.
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info('[SEB][objective] tab-switch limit exceeded → auto-submit');
      reportRef.current(PROCTOR_AUTO_SUBMIT, PROCTOR_DETAIL.tabSwitchLimit);
      submitRef.current(ObjSubmissionType.tabSwitch, 'Tab-switch limit exceeded');
    }
  };
  const onViolation = useCallback(
    (v: Violation) => {
      // Faculty-PAUSED → proctoring suspended: ignore every violation (no log, no count, no report,
      // no auto-submit) so the student can move around freely until the test resumes.
      if (pausedRef.current) return;
      logger.info(
        `[SEB][objective] violation: ${v.type}${monitoredRef.current ? '' : ' (open-book → ignored)'}`,
      );
      // FULL-FIDELITY record of this violation — unthrottled, undeduped, and carrying the SDK's
      // own description/metadata (which app, which service, which lockdown reason). The proctor
      // API only keeps one event per code per throttle window, and the on-device log is wiped
      // when the Submitted screen mounts, so this is the only complete and durable trace of an
      // attempt. Read this first when diagnosing "why did the student get warnings".
      datadog.rum.addAction('proctor_violation', {
        type: v.type,
        severity: v.severity,
        description: v.description,
        metadata: safeViolationMeta(v.metadata),
        test_id: testId,
        monitored: monitoredRef.current,
      });
      // OPEN BOOK (proctoring.tabMonitored false) → detect nothing: no proctoring log, no
      // threshold, no auto-submit. The guard itself stays mounted so SCREENSHOT-BLOCKING still
      // applies (it needs no permission and isn't one of the mode controls).
      if (!monitoredRef.current) return;
      // Phone calls are handled entirely via onCallStateChange (which distinguishes a ringing call
      // from an ANSWERED one) — skip the generic PHONE_CALL_DETECTED violation to avoid double logging.
      if (v.type === 'PHONE_CALL_DETECTED') return;
      // The away family goes through the per-away-period dedupe + local threshold; every OTHER
      // violation the SDK raises (screenshot, screen-record, VPN, external display, AI apps,
      // USB debug…) is reported straight to the proctoring log via its catalog code.
      if (AWAY_VIOLATIONS.has(v.type)) tabRef.current(v.type);
      else {
        // `isPolledViolation` ⇒ the guard re-raises this every few seconds while the
        // condition holds, so it collapses into one counted row. A discrete event (screenshot,
        // back press) is never collapsed — each occurrence stays its own row.
        appendObjProctorLog(testId, labelForViolation(v.type), isPolledViolation(v.type));
        reportRef.current(VIOLATION_PROCTOR[v.type]);
      }
    },
    [testId],
  );

  // ── Lockdown lost mid-exam (unpinned / Device Admin revoked / Guided Access ended) ──
  // `UNPINNED` self-heals (the guard re-pins immediately) so it's logged but never blocks.
  // The other two need the STUDENT to act, so the exam is blocked until lockdown is back:
  // Android → the system Device-Admin grant dialog; iOS → Guided Access instructions (the OS
  // gives apps no way to restart it). `onLockdownRestored` clears the block.
  const [lockdownLost, setLockdownLost] = useState<LockdownLostReason | null>(null);
  const onLockdownLost = useCallback(
    (reason: LockdownLostReason) => {
      // Faculty-PAUSED → proctoring suspended: don't block or log lockdown changes (the student is
      // free to leave the pinned app etc.). If a lockdown is still lost after resume, the guard
      // re-raises it on the next foreground/re-engage.
      if (pausedRef.current) return;
      logger.info(
        `[SEB][objective] lockdown lost: ${reason}${reason === 'UNPINNED' ? ' (self-heals)' : ' → blocking'}`,
      );
      if (reason !== 'UNPINNED') {
        setLockdownLost(reason);
        appendObjProctorLog(
          testId,
          reason === 'DEVICE_ADMIN_OFF'
            ? 'Device Admin revoked'
            : reason === 'GUIDED_ACCESS_OFF'
              ? 'Guided Access ended'
              : 'Exam lockdown lost',
        );
      }
    },
    [testId],
  );
  const onLockdownRestored = useCallback(() => {
    logger.info('[SEB][objective] lockdown restored');
    setLockdownLost(null);
  }, []);

  // Phone call during the test → a blocking overlay covering the questions. Two cases:
  //   • RINGING  → incoming call (usually AUTO-DECLINED on Android). Dismissible "Continue exam"
  //                popup; no penalty. If the ring is declined it clears itself on IDLE.
  //   • OFFHOOK  → the call was ANSWERED anyway (auto-decline didn't happen). Non-dismissible popup +
  //                proctoring: log it, report it, and count it toward the tab-switch threshold →
  //                auto-submit if the limit is exceeded. Fires ONCE per call episode.
  const [callPhase, setCallPhase] = useState<ExamCallPhase | null>(null);
  const [ringDismissed, setRingDismissed] = useState(false);
  const callAnsweredRef = useRef(false);
  // Answered-call penalty — a fresh closure each render (current `details`/threshold), like tabRef.
  const onCallAnsweredRef = useRef<() => void>(() => {});
  onCallAnsweredRef.current = () => {
    if (callAnsweredRef.current || doneRef.current) return;
    callAnsweredRef.current = true;
    tabCountRef.current += 1;
    appendObjProctorLog(testId, `Phone call answered #${tabCountRef.current}`);
    reportRef.current(VIOLATION_PROCTOR.PHONE_CALL_DETECTED);
    const threshold = details?.proctoring.tabSwitchThreshold ?? 0;
    logger.info(
      `[SEB][objective] phone call answered #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)'),
    );
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info('[SEB][objective] tab-switch limit exceeded (call answered) → auto-submit');
      reportRef.current(PROCTOR_AUTO_SUBMIT, PROCTOR_DETAIL.callAnswered);
      submitRef.current(ObjSubmissionType.tabSwitch, 'Phone call answered during exam');
    }
  };
  const onCallStateChange = useCallback((s: 'RINGING' | 'OFFHOOK' | 'IDLE') => {
    logger.info(`[SEB][objective] call state: ${s}`);
    // Faculty-PAUSED → proctoring suspended: no call popup/penalty (pause overlay covers the screen).
    if (pausedRef.current) {
      setCallPhase(null);
      return;
    }
    if (s === 'IDLE') {
      // Call ended / declined → clear the popup and reset the episode.
      setCallPhase(null);
      setRingDismissed(false);
      callAnsweredRef.current = false;
      return;
    }
    if (s === 'RINGING') {
      setCallPhase('ringing'); // dismissible popup, no penalty
      return;
    }
    setCallPhase('answered'); // OFFHOOK = answered
    onCallAnsweredRef.current();
  }, []);

  // Mid-test permission watchdog — a student mustn't be able to disable call detection / ringer
  // silencing after the pre-flight passed. On revocation → BLOCK the exam (overlay + re-grant)
  // AND log it, like the kiosk lockdown-lost flow. Clears automatically once re-granted.
  const onPermLost = useCallback(
    (perm: ExamPermission) => {
      // Faculty-PAUSED → proctoring suspended: don't report or log a permission change (the block
      // overlay is also gated off while paused). Re-checked by the watchdog after resume.
      if (pausedRef.current) return;
      // No dedicated catalog code → warningIssued, with WHICH permission in extra_details.
      const detail =
        perm === 'DND'
          ? PROCTOR_DETAIL.permissionRevokedDnd
          : PROCTOR_DETAIL.permissionRevokedPhoneState;
      reportRef.current({ action: 'warningIssued', eventCode: 'warningIssued', detail }, detail);
      appendObjProctorLog(
        testId,
        perm === 'DND' ? 'Do Not Disturb access revoked' : 'Phone permission revoked',
      );
      logger.info(
        `[SEB][objective] permission revoked mid-exam: ${perm} → blocking + warningIssued`,
      );
    },
    [testId],
  );
  const permWatch = useExamPermissionWatch(true, onPermLost);

  // [SEB] One-time trace of the resolved proctoring config for this exam (prints to the Metro
  // terminal). Grep the device log for "[SEB]" to follow the whole exam-guard lifecycle.
  useEffect(() => {
    const p = details?.proctoring;
    if (!p) return;
    logger.info(
      `[SEB][objective] guard config → monitored=${p.tabMonitored} disableKiosk=${!p.tabMonitored} ` +
        `tabThreshold=${p.tabSwitchThreshold} disableCopyPaste=${p.disableCopyPaste} mode=${p.mode}`,
    );
  }, [details?.proctoring]);
  // Don't raise a pin prompt once the test is submitting/navigating away: on a non-Device-Owner
  // device startLockTask() shows the system "Screen pinning → Got it" prompt, and a prompt
  // confirmed AFTER we navigate would pin the student on the Submitted screen. `doneRef` is set
  // the moment doSubmit starts, and reading it through a ref keeps this callback stable.
  const isExamEnding = useCallback(() => doneRef.current, []);

  // Clear the away-period dedup once the student is back, so the NEXT switch reports again — AND
  // correct the countdown for time spent in the background. The timer is a JS setInterval, which
  // the OS suspends while the app sits in recent-apps/background; left alone it would freeze there
  // and the student would gain all that away-time. So we stamp when the app leaves `active` and, on
  // return, subtract the elapsed wall-seconds (through capToDoe, so it never exceeds the real `doe`
  // deadline) and auto-submit if the clock ran out while away. A faculty PAUSE must NOT be charged,
  // so the correction is skipped while paused.
  useEffect(() => {
    let bgAt: number | null = null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        // Leaving foreground (background / inactive / recent-apps). Stamp only the FIRST transition
        // (iOS fires inactive→background) so we measure the whole away period, not the last hop.
        if (bgAt == null) {
          bgAt = Date.now();
          // Persist the current question before the app can be killed in the background — same
          // reason as the unmount save above. FIRST transition only, so an iOS
          // inactive→background pair doesn't send it twice.
          saveCurrentRef.current();
        }
        return;
      }
      awayRef.current = false;
      // NOTE: returning re-engages the kiosk, which may raise the "Screen pinning" prompt and
      // with it a self-inflicted APP_BACKGROUNDED. That used to be handled by disarming the
      // tab-switch grace HERE, on every single return — the blind spot behind QA's "home press
      // raises no violation". The guard now tells us when a prompt is actually raised
      // (`onKioskPrompt`), so the grace is armed only then.
      const away = bgAt != null ? Math.floor((Date.now() - bgAt) / 1000) : 0;
      bgAt = null;
      if (away <= 0 || doneRef.current || pausedRef.current) return;
      setSecs((cur) => {
        if (cur == null) return cur;
        const next = capToDoe(Math.max(0, cur - away));
        if (next <= 0 && !doneRef.current) {
          if (timerIdRef.current) clearInterval(timerIdRef.current);
          // Distinct from the in-app tick: the clock ran out while the app was BACKGROUNDED and
          // was only noticed on return, so the two cases are separable in the log.
          reportRef.current(PROCTOR_AUTO_SUBMIT, PROCTOR_DETAIL.timerExpiredWhileAway);
          submitRef.current(ObjSubmissionType.timerExpired, 'Timer expired'); // auto-submit
        }
        return next;
      });
    });
    return () => sub.remove();
  }, [capToDoe]);

  // Monitoring started — one report per session, once the catalog is available (the guard is
  // engaged by <ExamSessionGuard> as soon as the exam UI mounts).
  const monitorRef = useRef(false);
  useEffect(() => {
    if (monitorRef.current || !details || secs == null) return;
    monitorRef.current = true;
    reportRef.current(PROCTOR_MONITORING_STARTED);
    // Session context for incident analysis: the starting clock (so a later auto-submit can be
    // checked against it), the thresholds that drive auto-submit, and WHICH event codes this
    // test's catalog actually has — a missing code silently drops its events, so the catalog is
    // part of the evidence. `extra_details` can't carry this (it's a server-matched token), so
    // it goes to Datadog, which stamps platform + app version on every event itself.
    datadog.rum.addAction('proctor_session_started', {
      test_id: testId,
      start_secs: secs,
      monitored: details.proctoring.tabMonitored,
      tab_switch_threshold: details.proctoring.tabSwitchThreshold,
      doe: details.doe,
      resume: details.resume,
      catalog_codes: Object.keys(details.proctorEventIds).join(','),
    });
  }, [details, secs, testId]);

  // ── Realtime: live faculty control of this test (REALTIME.md) ────────────────
  // Both channels are subscribed only while the exam is live (`live`) and the screen is
  // focused (the seam handles focus).
  const studentId = useAppSelector(selectAuthProfile)?.user_id;

  // ⚠️ NO REST RECONCILE MID-EXAM — verified against the live backend: BOTH read endpoints are
  // attempt-counting session opens, not safe reads. Re-fetching either one during an active
  // session returns 409 "Multiple attempts to open test! You are disabled access to the test."
  // and can lock the student out of their own exam. So `onGap` deliberately does NOT refetch
  // (the usual REALTIME.md advice does not apply to this API).
  // What covers us instead: Centrifugo recovery replays the events missed while the socket was
  // down (observed: SUBSCRIBED with `recovered: true` after every background), each event
  // carries everything needed to apply it (`extra_seconds`, `new_doe`, `remaining_seconds`),
  // and the SERVER enforces the real deadline at submit — so a missed nudge can only make our
  // countdown cosmetically stale, never wrong at submission.
  const onGap = useCallback((): void => {
    logger.info('SOCKET: gap on the objective exam channel — no REST reconcile (see comment)');
  }, []);

  // Faculty ended the test / removed us. We still submit (type 5 / 2, mirroring the web student
  // app) so any answer this device hadn't saved yet is captured — but the faculty backend has
  // ALREADY finalized the attempt, so the call usually comes back 409 "Test is already
  // submitted!". `facultyEnded` makes that land on the Submitted screen instead of a retry
  // alert. Fires ONCE.
  const facultyEndRef = useRef(false);
  const forceFacultyEnd = useCallback(
    (note: string, type: ObjSubmissionTypeValue, variant: FacultyEndedVariant): void => {
      if (facultyEndRef.current || doneRef.current) return;
      facultyEndRef.current = true;
      setPaused(false); // never leave the pause overlay up over a submitting test
      showToast(note);
      reportRef.current(PROCTOR_AUTO_SUBMIT, PROCTOR_DETAIL.facultyEnded);
      void doSubmit(type, note, { facultyEnded: true, endedVariant: variant }).then(() => {
        // Only an OFFLINE abort leaves us in the test (doSubmit returns before starting) →
        // re-arm so a redelivery of the same event can try again.
        if (!doneRef.current) facultyEndRef.current = false;
      });
    },
    [doSubmit],
  );

  // ACTIVITY channel — everyone in this test. Carries the faculty controls plus the
  // faculty-grid signal `monitor.student_update`, which we IGNORE (filter strictly by type).
  useRealtimeSubscription<{
    extra_seconds?: number;
    pause_seconds?: number;
    new_doe?: string | null;
    student_ids?: number[];
  }>(
    { featureId: OBJECTIVE_FEATURE_ID, scope: 'activity', activityId: testId },
    {
      onEvent: (e) => {
        switch (e.type) {
          case 'exam.duration_extended': {
            // Faculty gave everyone +N seconds. Without an amount there's nothing safe to do —
            // we can't re-read REST mid-exam (see the onGap note) — so ignore it; the server
            // still honours the extra time at submit.
            const extra = Number(e.payload?.extra_seconds);
            if (!Number.isFinite(extra) || extra <= 0) return;
            setSecs((s) => capToDoe((s ?? 0) + extra));
            showToast(`Your faculty extended the test by ${Math.round(extra / 60)} min.`);
            break;
          }
          case 'exam.paused': {
            // Only HONOUR the pause when the test window still has more time left than the student's
            // own remaining answering time — i.e. there's buffer to absorb the pause without pushing
            // past the window close (`doe`). `(endtime − now) > remaining` → pause; otherwise ignore
            // (the window is the binding constraint, so pausing would eat into the student's time).
            const windowLeft = secondsUntil(doeRef.current);
            if (secsRef.current != null && windowLeft > secsRef.current) setPaused(true);
            break;
          }
          // Faculty moved the WINDOW's close time. Verified on device: the backend sends this as
          // its OWN event (the web handoff wrongly described it as exam.resumed + new_doe) and
          // the new deadline is in the payload — so re-cap locally, no REST read needed. Faculty
          // UI states it plainly: "students already mid-test keep their own clock", so only the
          // `doe` cap moves. A pushed-out doe relaxes the cap; a pulled-in one shortens us.
          case 'exam.end_time_extended': {
            if (!e.payload?.new_doe) return;
            doeRef.current = e.payload.new_doe;
            setSecs((s) => (s == null ? s : capToDoe(s)));
            break;
          }
          case 'exam.resumed': {
            // Verified on device: resume carries {new_doe: null, pause_seconds: N}. The frozen
            // countdown simply continues — it never ticked while paused, so `pause_seconds`
            // needs no compensation. A `new_doe` here (defensive) just moves the cap.
            if (e.payload?.new_doe) doeRef.current = e.payload.new_doe;
            setSecs((s) => (s == null ? s : capToDoe(s)));
            setPaused(false);
            break;
          }
          case 'exam.ended':
          case 'exam.force_submit':
            forceFacultyEnd(
              'Your faculty ended this test. Submitting your answers…',
              ObjSubmissionType.facultySubmitted,
              'ended',
            );
            break;
          case 'exam.student_removed': {
            // Broadcast form: empty list = everyone, otherwise only the listed students.
            const ids = e.payload?.student_ids;
            const mine = !ids || ids.length === 0 || (studentId != null && ids.includes(studentId));
            if (mine)
              forceFacultyEnd(
                'Your faculty removed you from this test.',
                ObjSubmissionType.interruption,
                'removed',
              );
            break;
          }
          default:
            break; // monitor.student_update etc. → faculty monitor only
        }
      },
      onGap,
    },
    live,
  );

  // PER-STUDENT channel — the backend PINS it to the authenticated student, so we send NO
  // studentId and anything arriving here is about US.
  useRealtimeSubscription<{ remaining_seconds?: number }>(
    { featureId: OBJECTIVE_FEATURE_ID, scope: 'student', activityId: testId },
    {
      onEvent: (e) => {
        switch (e.type) {
          case 'exam.time_updated': {
            // Faculty allowed US extra time → the server sends our ABSOLUTE remaining. Set it
            // (not a delta) so redelivery is idempotent.
            const rem = Number(e.payload?.remaining_seconds);
            if (!Number.isFinite(rem) || rem < 0) return;
            setSecs(capToDoe(rem));
            showToast('Your faculty updated your remaining time.');
            break;
          }
          case 'exam.student_removed':
            forceFacultyEnd(
              'Your faculty removed you from this test.',
              ObjSubmissionType.interruption,
              'removed',
            );
            break;
          default:
            break; // student.detail_update etc. → ignore
        }
      },
      onGap,
    },
    live,
  );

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

  // ⚠️ PLATFORM: iOS swipe-back. The assessments MODULE is a screen on the ROOT stack (swipe-back
  // enabled), so an edge-swipe during the exam pops the WHOLE module back to the dashboard — the
  // route-level gestureEnabled:false (routes.tsx) only blocks swiping WITHIN the assessments stack,
  // not the root screen that hosts it. Disable the PARENT (root) screen's gesture while the exam is
  // mounted, and restore it on unmount (submit → Submitted / exit). No-op on Android.
  useEffect(() => {
    const parent = navigation.getParent();
    parent?.setOptions({ gestureEnabled: false });
    // GC_015 — swipe-back is disabled app-wide, so leave the parent's gesture OFF on unmount
    // (don't restore it to true).
    return () => parent?.setOptions({ gestureEnabled: false });
  }, [navigation]);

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

  // Leave the test (exit sheet "Leave test"): fire the final submit (submitObjectiveTest, MANUAL)
  // in the BACKGROUND as a best-effort status write, then just go back — NO receipt screen (same
  // navigation as before). Skipped while offline so there's no offline alert on the way out (the
  // server-side timer / faculty finalisation covers that case). `mutate` (not awaited) fires the
  // POST; it completes on the server even though we navigate away immediately.
  const leaveTest = (): void => {
    // TEMP: background submit-on-leave is DISABLED for testing — leaving only goes back for now.
    // Flip SUBMIT_ON_LEAVE back to true to re-enable the submitObjectiveTest (manual) call.
    if (SUBMIT_ON_LEAVE && !doneRef.current && isOnline()) {
      doneRef.current = true;
      setLive(false);
      saveOne(idxRef.current, ansRef.current[idxRef.current] ?? null, 3);
      const built: ObjAnswerPayload[] = [];
      questions.forEach((qq, i) => {
        if (ansRef.current[i] != null)
          built.push(exam.buildAnswer(qq, ansRef.current[i]!, 2, markRef.current[i] ?? false));
      });
      const payload =
        built.length > 0
          ? built
          : [exam.buildAnswer(questions[0]!, null, ObjSubmissionType.interruption, false)];
      exam.submitMut.mutate({ submissionType: ObjSubmissionType.interruption, answers: payload });
    }
    navigation.goBack();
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
    <ExamSessionGuard
      examId={String(testId)}
      candidateId={String(testId)}
      config={{
        onViolation,
        onLockdownLost,
        onLockdownRestored,
        onCallStateChange,
        isExamEnding,
        // The guard is about to raise the "Screen pinning" prompt — ignore the backgrounding it
        // causes, and ONLY that one (see the grace comment above).
        onKioskPrompt,
        // OPEN BOOK → no kiosk/screen-pinning at all (screenshot-block still applies).
        disableKiosk: !(details?.proctoring.tabMonitored ?? true),
        // Unmonitored (open-book / relaxed) → start NO detection monitors: no AI-app/network/
        // accessibility/voice/call-DND/Bluetooth-system/process/integrity/clipboard watching, and
        // none of their native permission prompts (iOS Bluetooth, DND, phone-state). Mirrors the
        // same "relaxed" signal used for the kiosk; screenshot-block still applies.
        disableMonitoring: !(details?.proctoring.tabMonitored ?? true),
      }}
    >
      <GuidedAccessExamMarker />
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
              {title ? (
                <Text style={styles.topTitle} numberOfLines={1}>
                  {title}
                </Text>
              ) : (
                <View style={styles.topTitleSkeleton}>
                  <Skeleton width="60%" height={11} radius={4} />
                </View>
              )}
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
              {q.negativeMarks ? (
                <Text style={{ color: ST.danger }}> / −{Math.abs(q.negativeMarks)}</Text>
              ) : null}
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
              <RichText value={q.text} fontSize={16} selectable={false} />
            </View>
          ) : (
            // Question/option copy is ALWAYS blocked (not just under disable_copy_paste) — no
            // long-press selection here, and the rich (WebView) path is covered by RichText
            // selectable={false} above.
            <Text style={styles.qText} selectable={false}>
              {q.text}
            </Text>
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
                      <RichText value={opt.text} selectable={false} />
                    ) : (
                      <Text style={styles.optText} selectable={false}>
                        {opt.text}
                      </Text>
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
                    void doSubmit(ObjSubmissionType.manual);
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
              {/* Copy follows the REAL re-entry rule (attempts vs opened_count) — never promise
                  a return the test doesn't allow. See `canReenter`. */}
              <Text style={styles.confirmSub}>
                {canReenter ? (
                  <>
                    The timer keeps running while you&apos;re away. You can come back and continue
                    until it ends.
                  </>
                ) : (
                  <>
                    The timer keeps running while you&apos;re away, and this is your last attempt —
                    you <Text style={styles.bold}>won&apos;t be able to re-enter</Text>. If
                    you&apos;ve finished, submit instead of leaving.
                  </>
                )}
              </Text>
              <View style={{ gap: 9, marginTop: 18 }}>
                <Touchable
                  accessibilityLabel="Leave test"
                  // Same as before — go back — plus a background submitObjectiveTest (manual). No
                  // receipt screen; see leaveTest.
                  onPress={() => {
                    setSheet(null);
                    leaveTest();
                  }}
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

        {/* ── paused by faculty (realtime `exam.paused`) ──
            A plain absolute-fill overlay (never a native Modal — see CLAUDE.md): it covers the
            whole exam so no answer can change, and the countdown is frozen behind it. It has no
            dismiss — only the faculty's `exam.resumed` clears it. */}
        {paused ? (
          <View style={styles.pauseOverlay}>
            <View style={styles.pauseCard}>
              <View style={styles.pauseIcon}>
                <Icon.clock size={22} color={ST.warning} />
              </View>
              <Text style={styles.pauseTitle}>Test paused</Text>
              <Text style={styles.pauseSub}>
                Your faculty paused this test. Your timer is on hold and will continue when they
                resume it.
              </Text>
              <Text style={styles.pauseClock}>{clockOf(secs)}</Text>
            </View>
          </View>
        ) : null}

        {/* LOCKDOWN LOST — blocking, no dismiss. The student must restore the lockdown; it
            clears itself via onLockdownRestored once the guard sees it back in force.
            ⚠️ PLATFORM: Android can re-grant in-app (Device Admin dialog); iOS Guided Access
            is user-only, so there we can only instruct. */}
        {lockdownLost && !paused ? (
          <View style={styles.pauseOverlay}>
            <View style={styles.pauseCard}>
              <View style={[styles.pauseIcon, { backgroundColor: ST.dangerSoft }]}>
                <Icon.shield size={22} color={ST.danger} />
              </View>
              <Text style={styles.pauseTitle}>Exam lock removed</Text>
              <Text style={styles.pauseSub}>
                {lockdownLost === 'GUIDED_ACCESS_OFF'
                  ? 'Guided Access was turned off. Triple-click the side button and tap Start to turn it back on — your test stays paused until then.'
                  : 'Screen pinning permission was removed, so this test can no longer be locked. Enable it to continue — your test stays paused until then.'}
              </Text>
              {/* ⚠️ PLATFORM: iOS-only — show HOW to restart Guided Access. */}
              {Platform.OS === 'ios' && lockdownLost === 'GUIDED_ACCESS_OFF' ? (
                <View style={styles.lockGuide}>
                  <GuidedAccessGuide variant="start" />
                </View>
              ) : null}
              {Platform.OS === 'android' && lockdownLost === 'DEVICE_ADMIN_OFF' ? (
                <PrimaryButton
                  label="Enable"
                  bg={tone.solid}
                  height={44}
                  fontSize={14}
                  onPress={() => requestExamAdmin()}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        {/* PHONE CALL — 'ringing' is dismissible via "Continue exam"; 'answered' is blocking (clears
            on IDLE) and was penalised above. Suppressed while faculty-paused. */}
        {callPhase && !paused && !(callPhase === 'ringing' && ringDismissed) ? (
          <ExamCallOverlay
            phase={callPhase}
            onContinue={callPhase === 'ringing' ? () => setRingDismissed(true) : undefined}
          />
        ) : null}

        {/* REQUIRED PERMISSION revoked mid-test — blocking + re-grant, clears once restored.
            Suppressed while faculty-paused (proctoring suspended → the pause overlay covers it). */}
        {permWatch.lost && !paused ? (
          <View style={styles.pauseOverlay}>
            <View style={styles.pauseCard}>
              <View style={[styles.pauseIcon, { backgroundColor: ST.dangerSoft }]}>
                <Icon.shield size={22} color={ST.danger} />
              </View>
              <Text style={styles.pauseTitle}>Permission turned off</Text>
              <Text style={styles.pauseSub}>
                {permWatch.lost === 'PHONE_STATE'
                  ? 'Phone permission was turned off — it detects calls during the exam. Turn it back on to continue.'
                  : 'Do Not Disturb access was turned off — it keeps calls silent during the exam. Turn it back on to continue.'}
              </Text>
              <PrimaryButton
                label="Enable"
                bg={tone.solid}
                height={44}
                fontSize={14}
                onPress={permWatch.regrant}
              />
            </View>
          </View>
        ) : null}

        {/* full-screen image viewer (above the sheets) */}
        {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
      </View>
      {/* Faculty-PAUSED → proctoring suspended: hide the guard's warning banner too. */}
      {paused ? null : <ViolationBanner />}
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
  // Same height as the topTitle line so the bar doesn't shift when the real title lands.
  topTitleSkeleton: { height: 17, justifyContent: 'center' },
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
  bold: { fontFamily: FONTS.sansBold, color: T.ink },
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
  pauseOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80, // above the sheets — nothing is interactive while paused
    backgroundColor: 'rgba(18,16,14,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  lockGuide: { alignSelf: 'stretch', marginTop: 14 },
  pauseCard: {
    width: '100%',
    backgroundColor: T.surface,
    borderRadius: 18,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  pauseIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: `${ST.warning}1A`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pauseTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  pauseSub: {
    fontSize: 13,
    color: T.muted,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  pauseClock: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.ink, marginTop: 16 },
});
