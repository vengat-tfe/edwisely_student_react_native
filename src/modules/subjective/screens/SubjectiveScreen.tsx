// Subjective assessment — full student flow (1:1 with the prototype):
// instructions → mode → test (per-question / bulk) → receipt → results → detail.
// Whole-test timer (auto-submit at 0). Phase-1 proctoring via useProctoring
// (full screen, tab-switch/focus-loss warn+blur, network banner). No API — fake data.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import {
  ExamSessionGuard,
  requestDndAccess,
  requestExamAdmin,
  runPreFlightCheck,
  type LockdownLostReason,
  type PreFlightFailure,
  type Violation,
} from 'react-native-exam-guard';
import { SystemBars } from 'react-native-edge-to-edge';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError, isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';
import {
  ErrorState,
  ExamCallOverlay,
  FacultyEndedNotice,
  GuidedAccessExamMarker,
  GuidedAccessIntroMarker,
  GuidedAccessGuide,
  GuidedAccessSetupPanel,
  Loader,
  Touchable,
  type ExamCallPhase,
  type FacultyEndedVariant,
} from '@core/components';
import { useExamPermissionWatch, useKeepScreenAwake, useNetwork } from '@core/hooks';
import { useRealtimeSubscription } from '@core/realtime';
import {
  hideLoader,
  isOnline,
  logger,
  preflightText,
  showAlert,
  showLoader,
  showOfflineAlert,
  showToast,
} from '@core/utils';

import { ImageViewer, WebViewPrewarm } from '@modules/assessments';

import { QuestionBody } from '../components';
import { FileViewer } from '../FileViewer';
import {
  subjectiveKeys,
  useRecordProctorAction,
  useSubjectiveResults,
  useSubjectiveTest,
  useSubmitQuestion,
  useSubmitTest,
  useTrackSession,
  useUpdateSeen,
  useUploadAnswerSheet,
} from '../hooks/useSubjective';
import { useProctoring } from '../hooks/useProctoring';
import { useTimeSpentLedger } from '../hooks/useTimeSpentLedger';
import {
  PERQ_FORMATS,
  PERQ_MAX_FILES,
  PERQ_MAX_SIZE_MB,
  PROCTOR_DETAIL,
  PROCTOR_EVENT_CODE,
  safeViolationMeta,
  VIOLATION_EVENT,
} from '../data/exam';
import {
  downloadUploadedFile,
  pickAttachment,
  type AttachSource,
  type PickedFile,
} from '../pickers';
import { SubjectiveResultsScreen } from './SubjectiveResultsScreen';
import { Icon } from '../Icons';
import { FONTS, HERO_GRADIENT, PRIMARY, ST, T } from '../theme';
import {
  SubmissionType,
  type AnswerMode,
  type Exam,
  type ProctorAction,
  type ProctorActionResult,
  type ProctorEventCode,
  type Question,
  type SubjectiveScreenName,
  type SubjectiveStackParamList,
  type SubmissionTypeValue,
} from '../types';

// Hardcoded until the dashboard passes a questionnaire_id through (mirrors the
// course module's TEST_SUBJECT). Current live test id.
const TEST_QUESTIONNAIRE_ID = 1851;
// Paste guard FALLBACK: the primary detector compares the inserted text against the clipboard
// (catches short pastes too). This backstops it — a single onChangeText that grows the field by
// more than this many characters is treated as a paste even if the clipboard cache is stale. Set
// above a gesture-typed/autocorrected word (~15) so normal input is never blocked.
const PASTE_CHAR_THRESHOLD = 20;
// Min gap between two recordProctorAction reports for the SAME event_code, so a chatty signal
// (rapid network flaps, repeated screenshot attempts…) can't flood the API. Matches the
// objective exam's PROCTOR_THROTTLE_MS. Does NOT apply to the counted tab_switch / full_screen
// path (those go through sendProctorAction, which the threshold logic depends on).
const PROCTOR_THROTTLE_MS = 10_000;
// Elapsed-time reporting cadence (both modes) — mirrors web's 30 s. The backend computes the
// countdown as timelimit − recorded time, and the timer is taken from the SERVER on every open
// (nothing is stored on the device), so these deltas are what stop a close/kill + reopen from
// handing time back. Plus a report on backgrounding, on leaving a question and before submitting.
const TIME_REPORT_MS = 30_000;

/** Questions grouped by their PART (section), in order — questions are already sorted by
 *  section in mapApiToExam, so a part is a consecutive run. Used for parts segregation in the
 *  palette and the one_go question list. `indices` are the questions' positions in the exam. */
const groupByPart = (qs: Question[]): { name: string; instructions: string; indices: number[] }[] =>
  qs.reduce<{ name: string; instructions: string; indices: number[] }[]>((groups, q, i) => {
    const last = groups[groups.length - 1];
    if (last && last.name === q.topic) last.indices.push(i);
    else groups.push({ name: q.topic, instructions: q.partInstructions ?? '', indices: [i] });
    return groups;
  }, []);
// Strip emoji from answer text — emoji are not valid answer content and must not be entered
// (there's no RN prop to hide the keyboard's emoji key, so we filter on input). Covers
// supplementary-plane emoji (surrogate pairs U+1F000–U+1FFFF via high surrogates \uD83C–\uD83E)
// plus the common BMP symbol / dingbat / technical blocks and the emoji joiners (variation
// selectors, ZWJ, keycap). Deliberately Hermes-safe — explicit UTF-16 code-unit ranges, NOT
// \p{Extended_Pictographic} (Hermes's Unicode-property-escape support is inconsistent and a bad
// regex would throw mid-exam). Arrows (U+2190–U+21FF) are left in — a student may legitimately
// write "→" in an answer.
const EMOJI_RE = new RegExp(
  // Joiners (variation selectors / ZWJ / keycap) are standalone alternations, NOT class
  // members, so eslint no-misleading-character-class stays quiet; new RegExp keeps the
  // source free of invisible characters.
  '[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]' +
    '|[\\u2300-\\u23FF\\u2600-\\u27BF\\u2B00-\\u2BFF\\u2122\\u2139\\u3030\\u303D\\u3297\\u3299]' +
    '|\\uFE0F|\\uFE0E|\\u200D|\\u20E3',
  'g',
);
const stripEmoji = (s: string): string => s.replace(EMOJI_RE, '');
// The contiguous run of characters a change INSERTED, via a common prefix/suffix diff. A paste
// drops the whole clipboard in as ONE such run (even when it replaces a selection); typing /
// gesture / autocorrect never insert a run equal to the clipboard in a single change. The paste
// guard matches this run against the cached clipboard so even a SHORT paste is caught with no
// length threshold and no false positives.
const insertedRun = (before: string, after: string): string => {
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p += 1;
  let s = 0;
  while (
    s < after.length - p &&
    s < before.length - p &&
    before[before.length - 1 - s] === after[after.length - 1 - s]
  ) {
    s += 1;
  }
  return after.slice(p, after.length - s);
};
// READ_PHONE_STATE — a standard Android runtime permission powering incoming-call detection
// during the exam (blur + log). Not one the exam-guard library grants, so it's checked/requested
// app-side and folded into the same pre-flight gate (mirrors IntroScreen). Android-only.
const READ_PHONE_STATE = PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE;
const hasReadPhoneState = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !READ_PHONE_STATE) return true;
  return PermissionsAndroid.check(READ_PHONE_STATE);
};
// Per-question upload rules (PERQ_FORMATS / PERQ_MAX_FILES / PERQ_MAX_SIZE_MB) now live in
// data/exam.ts so the instructions line and the attach UI advertise the SAME rules.
// Two picks are the "same file" if they share a uri, or the same name + byte size
// (the case of re-selecting the same document, which the picker returns identically).
const isSameFile = (a: PickedFile, b: PickedFile): boolean =>
  a.uri === b.uri || (a.name.toLowerCase() === b.name.toLowerCase() && a.sizeBytes === b.sizeBytes);
// Friendly label for an already-uploaded file, from its URL's last path segment.
const savedFileLabel = (url: string, index: number): string => {
  const base = decodeURIComponent((url.split('?')[0] ?? '').split('/').pop() ?? '');
  return base || `Answer file ${index + 1}`;
};
// Countdown clock: mm:ss under an hour, hh:mm:ss once the remaining time reaches 60 min.
const fmt = (s: number): string => {
  const total = Math.max(0, Math.floor(s));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const hh = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  return hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
};
const hexPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

const HeroBg = ({ width, height }: { width: number; height: number }): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="sj-hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="0.55" stopColor={HERO_GRADIENT[1]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#sj-hero)" />
      <Polygon points={hexPoints(width - 148, -28, 180, 180)} fill="rgba(255,255,255,0.09)" />
    </Svg>
  );
};

/**
 * Outer screen: loads the test (getSubjectiveTest) and shows the shared LOADING /
 * ERROR states (same components every feature uses). Fires the fire-and-forget
 * "seen" + "session" pings once. The flow itself runs in <SubjectiveFlow> below,
 * which only mounts once `exam` is available (so its state can init from it).
 */
export const SubjectiveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<SubjectiveStackParamList, 'Subjective'>>();
  // From the activity wall: the tapped test's id and whether to open results.
  const questionnaireId = route.params?.questionnaireId ?? TEST_QUESTIONNAIRE_ID;
  const viewResult = route.params?.view === 'result';
  // Opening straight to results needs only getStudentSubjectiveTestResults — skip
  // the getSubjectiveTest call entirely in that case.
  const {
    data: exam,
    isLoading,
    isError,
    error,
    refetch,
  } = useSubjectiveTest(questionnaireId, !viewResult);
  // NOTE: mark-seen + tracking-session are fired inside SubjectiveFlow when the student
  // actually STARTS answering (screen → 'test'), not here on the instructions screen.

  // Explicit "view results" (the activity wall's view_result → the "View result" action) → the
  // results screen, which fetches its own data.
  if (viewResult) {
    return <SubjectiveResultsScreen testId={questionnaireId} onExit={() => navigation.goBack()} />;
  }
  // getSubjectiveTest in-body 204 = a TERMINAL business message from the backend — e.g. "You have
  // exceeded the allowed tab switch limit … You cannot continue the test", or the attempt is over.
  // SHOW that message (error.details) instead of routing to the results screen: routing there fired
  // getStudentSubjectiveTestResults and replaced the real reason with a generic "results not
  // available" flow. Results stay reachable from the activity wall (view_result → the branch above)
  // once released.
  if (isError && error instanceof ApiError && error.status === 204) {
    const msg =
      typeof error.details === 'string' && error.details.trim().length > 0
        ? error.details
        : 'You can’t continue this test.';
    return (
      <View style={[styles.root, styles.notice]}>
        <View style={styles.noticeIcon}>
          <Icon.shield size={26} color={ST.warning} />
        </View>
        <Text style={styles.noticeText}>{msg}</Text>
        <Touchable
          accessibilityLabel="Back to tests"
          onPress={() => navigation.goBack()}
          style={[styles.lgPrimary, { alignSelf: 'stretch', marginTop: 22 }]}
        >
          <Text style={styles.lgPrimaryText}>Back to tests</Text>
        </Touchable>
      </View>
    );
  }
  if (isError) {
    return (
      <View style={[styles.root, { paddingTop: 60 }]}>
        <ErrorState error={error} onRetry={() => void refetch()} />
      </View>
    );
  }
  if (isLoading || !exam) {
    return (
      <View style={styles.root}>
        <Loader
          label="Loading your test…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }
  return <SubjectiveFlow exam={exam} questionnaireId={questionnaireId} />;
};

const SubjectiveFlow = ({
  exam,
  questionnaireId,
}: {
  exam: Exam;
  questionnaireId: number;
}): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  // Reactive connectivity for the pre-test (instructions) screen — the proctoring NetInfo
  // listener only runs while screen === 'test', so it can't drive the Start/Resume button.
  // This shared app-wide subscription can, so we can block entering the exam while offline
  // (entering offline would fail session/save/submit and, in kiosk mode, try to pin offline).
  const netConnected = useNetwork().isConnected;

  // REMAINING TIME comes from the SERVER on every open (getSubjectiveTest's
  // remaining_test_duration, computed from the time-spent it has recorded). Nothing about the
  // timer is persisted on the device — a saved deadline used to override the server and went
  // stale after a faculty reopen / time extension (issue 15). The elapsed-time reports (every
  // TIME_REPORT_MS, on backgrounding, on leaving a question and before submitting) keep the
  // server's value accurate, so closing and reopening can't hand time back.
  // ── time-spent ledger — what the server has actually ACCEPTED (see useTimeSpentLedger) ──
  const ledger = useTimeSpentLedger(questionnaireId);
  // When the CURRENT question was first shown. Time since then has NOT been reported yet, so
  // it's invisible to the server. Reset on question change AND at the moment we report.
  const qShownAt = useRef(Date.now());
  const currentQuestionSecs = (): number =>
    Math.max(0, Math.round((Date.now() - qShownAt.current) / 1000));
  // Adopt a server-provided remaining. The server computed it from the time-spent it has
  // accepted, so subtract everything we're still holding (queued failed pushes + the live
  // current-question time) — otherwise the student is handed back time they already used.
  const adoptRemaining = (serverSecs: number): number =>
    Math.max(0, serverSecs - ledger.unsyncedSecs(currentQuestionSecs()));

  // IN-MEMORY wall-clock deadline for this screen session only (never persisted). Lets the
  // countdown stay accurate across backgrounding — the 1 s setTimeout is throttled/paused while
  // the app is in the background — by recomputing from it on return to the foreground.
  const deadlineRef = useRef<number | null>(null);
  const pinDeadline = (secsLeft: number): void => {
    deadlineRef.current = Date.now() + secsLeft * 1000;
  };
  // Timer start (fresh start AND resume): always the server's remaining, minus the time we're
  // still holding that the server hasn't been told about yet.
  const resolveRemainingSecs = (): number => {
    const rem = adoptRemaining(exam.remainingSec);
    pinDeadline(rem);
    return rem;
  };

  // ── API mutations (per-Q submit / bulk upload / final submit / telemetry) ──
  const submitQuestion = useSubmitQuestion();
  const uploadSheet = useUploadAnswerSheet();
  const submitTestM = useSubmitTest();
  const recordProctor = useRecordProctorAction();
  const seen = useUpdateSeen();
  const session = useTrackSession();
  // True while re-fetching already-uploaded files before a per-question save (web-style full-set
  // upload) — folded into `saving` so the "Saving…" loader shows and Save & next stays disabled.
  const [preparingUpload, setPreparingUpload] = useState(false);
  const saving = submitQuestion.isPending || preparingUpload;
  // True for the WHOLE final-submit sequence (auto or manual: time-spent → save → submit,
  // or bulk upload → submit). While set, an OPAQUE "Submitting…" screen (see the early
  // return below) covers everything — so the test / "Resume assessment" instructions don't
  // sit dimmed behind the loader during auto-submit.
  const [finalizing, setFinalizing] = useState(false);
  // A REQUIRED final submit (timer expired / system auto-submit) that couldn't run because the
  // device is offline. We must NOT show the "Submitting…" screen while offline: it drops the
  // <ExamSessionGuard> from the tree, which UNPINS the app (that's how a student could escape the
  // lock by hammering submit with no network). Instead we hold here — guard still mounted, student
  // still pinned — and the reconnect effect fires the submit the instant the network returns.
  // null = nothing pending.
  const [pendingSubmit, setPendingSubmit] = useState<SubmissionTypeValue | null>(null);
  // Dim global blocking loader (<LoaderHost/>) — for the quick per-question answer save only.
  // The final submit is NOT here; it's covered by the opaque "Submitting…" screen. Reads keep
  // their own <Loader>. The time-spent push is deliberately NOT included: it's a background
  // report (now with a retry), and blocking the screen on it would dim the UI for a call that
  // saves nothing — e.g. leaving an untouched question fires only that.
  const busy = saving && !finalizing;
  useEffect(() => {
    if (!busy) return undefined;
    showLoader('Saving…');
    return () => hideLoader();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const [screen, setScreen] = useState<SubjectiveScreenName>('instructions');
  // Server-sourced proctoring log for the RECEIPT — from getStudentSubjectiveTestResults
  // (proctor_actions), the SAME log the results screen shows. Replaces the old in-memory
  // proctor.events, which weren't retained across a resume (the reported bug). Fetched only once
  // the student reaches the receipt; when the server reports no events the section is hidden.
  // Only fetch the receipt's proctoring log for a MONITORED test — open-book is unproctored, so
  // there's nothing to show and no reason to call the results endpoint (SUB issue 19: proctoring
  // log only for monitored tests, never open-book).
  const receiptResults = useSubjectiveResults(
    questionnaireId,
    screen === 'receipt' && exam.monitored,
  );
  const receiptProctorLog = receiptResults.data?.proctorActions ?? [];
  const [agreed, setAgreed] = useState(false);
  const [mode, setMode] = useState<AnswerMode>('perq');
  const [qi, setQi] = useState(0);
  // Live typed answer text per question. Pre-filled from any previously-saved
  // answer (resume) — see exam.questions[i].savedAnswer. Sent to
  // submitSubjectiveTestQuestion as `answer`. Kept separate from q.answer, which
  // is the fake/demo answer the results screens still render.
  const [answers, setAnswers] = useState<string[]>(() =>
    exam.questions.map((q) => q.savedAnswer ?? ''),
  );
  // Per-question attachments — MULTIPLE files allowed per question (per-Q mode).
  const [attachments, setAttachments] = useState<PickedFile[][]>(() =>
    exam.questions.map(() => []),
  );
  // Previously-uploaded answer files (resume), now EDITABLE. Seeded from getSubjectiveTest's
  // answer_url per question. On every per-question save these are re-fetched (cached) and re-sent
  // in answer_url together with any new picks — web's model (see buildFiles); dropping one here
  // removes it from the server on the next save, since the backend replaces the set with what's
  // sent. Was previously rendered read-only — the reported bug was that resumed uploads could be
  // neither removed nor replaced.
  const [savedUrls, setSavedUrls] = useState<string[][]>(() =>
    exam.questions.map((q) => q.savedFileUrls ?? []),
  );
  // The already-uploaded files the SERVER holds right now per question. Seeded from the load, then
  // set to the kept list after every successful save (markServerKept). Drives "was an uploaded
  // file removed?" (→ the question must be saved so the server drops it).
  const [serverUrls, setServerUrls] = useState<string[][]>(() =>
    exam.questions.map((q) => q.savedFileUrls ?? []),
  );
  // Which questions have actually been PERSISTED to the server (submitSubjectiveTestQuestion
  // succeeded) — drives the progress bar + palette "done" state. Typing alone must NOT
  // mark a question done; only a successful save does. Seeded from the resumed attempt
  // (a saved answer/file already on the server counts as done).
  const [saved, setSaved] = useState<boolean[]>(() =>
    exam.questions.map((q) => Boolean(q.savedAnswer?.trim()) || (q.savedFileUrls?.length ?? 0) > 0),
  );
  const [bulkAttachments, setBulkAttachments] = useState<PickedFile[]>([]);
  // one_go resume: the combined sheet ALREADY on the server (getSubjectiveTest.answer_sheet_*).
  // Shown in the upload box instead of an empty box (the "existing submissions not retained on
  // resume" fix), and it satisfies "file required" on submit. ✕ clears it locally so the student
  // can pick a replacement (one_go allows a single file); a new upload replaces it server-side.
  const [savedSheet, setSavedSheet] = useState<Exam['savedAnswerSheet']>(exam.savedAnswerSheet);
  // Files in the combined submission = kept server sheet + newly picked ones.
  const bulkFileCount = bulkAttachments.length + (savedSheet ? 1 : 0);
  const [secs, setSecs] = useState(exam.remainingSec);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Which target the attach chooser is open for (null = closed). Per-question files
  // go to the current question; bulk files are validated against the one_go rules.
  const [attachKind, setAttachKind] = useState<'perq' | 'bulk' | null>(null);
  // File open in the in-app viewer (null = closed). Handles both locally-picked files
  // (uri = file://) and already-uploaded ones from a resume (uri = https URL).
  const [viewTarget, setViewTarget] = useState<{ uri: string; name?: string } | null>(null);
  // Inline question image open in the full-screen preview (null = closed). Fed by QuestionBody's
  // onImagePress — the state setter itself is passed (stable identity → memoised RichText intact).
  const [imageViewer, setImageViewer] = useState<string | null>(null);
  // Part-instructions note on the test screen — opened via the ⓘ next to the PART label (web
  // shows them behind an ⓘ toggle during the test). Stays as toggled while moving questions.
  const [partInsOpen, setPartInsOpen] = useState(false);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const startEpoch = useRef(Date.now());
  // Fires the one-time "5 minutes remaining" heads-up (before the final red-timer urgency).
  const warned5 = useRef(false);
  // Set when faculty ends/removes over realtime — drives the receipt's FacultyEndedNotice banner
  // ('ended' = whole session, 'removed' = just this student); guards a single force-submit.
  const [endedVariant, setEndedVariant] = useState<FacultyEndedVariant | null>(null);
  const facultyEndedRef = useRef(false);

  // ── Faculty "extend exam duration" over realtime (Centrifugo) ──
  // Subscribe ONLY while the student is answering (screen === 'test'), to the subjective activity channel
  // (backend builds it from featureId 3 + activityId). On `exam.duration_extended`: add the
  // seconds to the LIVE countdown AND bump the pinned deadline so a resume reflects it (this
  // is the one sanctioned exception to the "server can only shorten" deadline rule). REST is
  // truth — a missed critical (versioned) event → silent refetch of the test. Auto-unsubscribes
  // on blur/unmount.
  const qc = useQueryClient();
  // On a version gap (a missed critical exam.* event), the doc says resync the countdown from
  // REST truth. Invalidate the test query, then re-pull `remaining_test_duration` into the timer
  // when the refetched `exam` prop arrives (the countdown is independent screen state).
  const reconcileRef = useRef(false);
  const reconcile = (): void => {
    reconcileRef.current = true;
    void qc.invalidateQueries({ queryKey: subjectiveKeys.test(questionnaireId) });
  };
  useEffect(() => {
    if (reconcileRef.current && exam) {
      reconcileRef.current = false;
      // REST's remaining is server-computed too → subtract our unsynced time before adopting it.
      const rem = adoptRemaining(exam.remainingSec);
      setSecs(rem);
      pinDeadline(rem);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam]);

  // TEST channel (scope 'activity'). For a STUDENT this carries only `exam.ended`; it also carries
  // the faculty-grid signal `monitor.student_update`, which we IGNORE (filter strictly by type).
  useRealtimeSubscription(
    { featureId: 3, scope: 'activity', activityId: questionnaireId },
    {
      onEvent: (e) => {
        if (e.type === 'exam.ended') {
          forceFacultyEnd('Faculty ended this test', 'ended');
        }
      },
      onGap: reconcile,
    },
    screen === 'test',
  );

  // PER-STUDENT channel (scope 'student' — the backend PINS it to the authenticated student, so we
  // send NO student_id and any event here is about US). `student.detail_update` is for the faculty
  // monitor → ignore.
  useRealtimeSubscription<{ remaining_seconds?: number; new_doe?: string | null }>(
    { featureId: 3, scope: 'student', activityId: questionnaireId },
    {
      onEvent: (e) => {
        switch (e.type) {
          case 'exam.time_updated': {
            // Faculty changed duration/end-time → the server sends OUR absolute remaining
            // (min(duration−spent, doe−now)). It's computed from the time-spent the server has
            // ACCEPTED, so subtract what we're still holding (unreported current-question time +
            // any queued failed push) before adopting it — otherwise the student gets back time
            // they already used. SET the countdown (not a delta) and re-pin the in-memory
            // deadline (background accuracy). Idempotent on redelivery.
            const rem = Number(e.payload?.remaining_seconds);
            if (!Number.isFinite(rem) || rem < 0) return;
            const eff = adoptRemaining(rem);
            setSecs(eff);
            pinDeadline(eff);
            break;
          }
          case 'exam.student_removed':
            // This channel is ours → receiving it means WE were removed.
            forceFacultyEnd('Faculty removed you from this test', 'removed');
            break;
          default:
            break; // student.detail_update etc. → ignore
        }
      },
      onGap: reconcile,
    },
    screen === 'test',
  );

  // Mark the activity seen + open the tracking session ONCE, when the student first
  // enters the answering screen (screen → 'test') — not while reading instructions.
  const startedRef = useRef(false);
  useEffect(() => {
    if (screen !== 'test' || startedRef.current) return;
    startedRef.current = true;
    seen.mutate(questionnaireId);
    session.mutate(questionnaireId);
    // Exam monitoring has begun → log it to the proctoring record (monitoringStarted). No-op for
    // open book (reportProctorEvent gates on exam.monitored). Via the ref — reportProctorEvent is
    // defined further down, and this effect must not depend on it.
    reportProctorEventRef.current('monitoringStarted');
    // Re-push any time-spent left queued by a previous session (failed pushes survive a kill),
    // so the server's record — and therefore its remaining — heals as early as possible.
    void ledger.flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, questionnaireId]);

  // Report each distraction (tab switch / app left / call) to the backend, then
  // enforce the configured tab-switch threshold from the returned counts.
  const enforcedRef = useRef(false);
  // Local tab-away counter — enforced SYNCHRONOUSLY so a slow recordProctorAction round-trip
  // can't let a second switch slip through before the first is enforced (issue: Restricted Mode
  // allowed >1 tab switch). The server's cumulative count reconciles as the source of truth in
  // enforceProctorLimit (which bumps this if the server is ahead).
  const tabAwayRef = useRef(0);
  const proctor = useProctoring(
    screen === 'test',
    startEpoch.current,
    (action) => {
      // The hook only reports tab switches (full-screen goes through reportFullScreenRef); the
      // guard also narrows `action` to 'tab_switch' for sendProctorAction.
      if (action !== 'tab_switch') return;
      // Enforce the threshold off the local counter first — don't wait for the network.
      tabAwayRef.current += 1;
      enforceTabAway(tabAwayRef.current);
      sendProctorAction(action);
    },
    // Suppress tab-switch reporting/logging whenever the test isn't monitored — which now
    // includes open book (monitored folds in openBook), even if the backend left
    // disable_tab_switch=0. Open book must NOT generate proctoring logs.
    !exam.monitored,
  );

  // Exam-guard: pre-flight gate on start + tab-switch sourced from the SDK. The SDK's
  // APP_BACKGROUNDED violation drives proctor.reportTabSwitch() (→ blur + recordProctorAction
  // + threshold), replacing the hook's old AppState detection. A ref keeps `onViolation`
  // stable while always calling the latest reporter.
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightFailures, setPreflightFailures] = useState<PreFlightFailure[]>([]);
  const pendingModeRef = useRef<AnswerMode | null>(null);
  // Guards overlapping device re-checks — the awaited runtime-permission grant AND the
  // return-to-foreground listener can both fire for a single grant.
  const rechecking = useRef(false);
  const reportTabRef = useRef(proctor.reportTabSwitch);
  reportTabRef.current = proctor.reportTabSwitch;
  // Latest telemetry-event reporter (reportProctorEvent, defined below) behind a ref, so the
  // STABLE guard callbacks (handleViolation / handleLockdownLost, captured once on mount) can
  // report catalog events without being re-created.
  const reportProctorEventRef = useRef<(code: ProctorEventCode, detail?: string) => void>(() => {});
  // ── Lockdown lost mid-exam (unpinned / Device Admin revoked / Guided Access ended) ──
  // `UNPINNED` self-heals (the guard re-pins immediately) → logged, never blocks. The other
  // two need the STUDENT to act, so the exam is blocked until it's restored.
  // ⚠️ PLATFORM: Android can re-grant in-app (Device Admin dialog); iOS Guided Access is
  // user-only, so there we can only instruct.
  const [lockdownLost, setLockdownLost] = useState<LockdownLostReason | null>(null);
  const handleLockdownLost = useCallback((reason: LockdownLostReason) => {
    logger.info(
      `[SEB][subjective] lockdown lost: ${reason}${reason === 'UNPINNED' ? ' (self-heals)' : ' → blocking'}`,
    );
    // Record it to the proctoring log: iOS Guided-Access exit has its own catalog code; the
    // Android unpin / Device-Admin-revoked cases have none → warningIssued, with WHICH of the
    // two it was in extra_details.
    reportProctorEventRef.current(
      reason === 'GUIDED_ACCESS_OFF' ? 'guidedAccessExited' : 'warningIssued',
      reason, // UNPINNED / DEVICE_ADMIN_OFF / GUIDED_ACCESS_OFF — already a canonical token
    );
    if (reason !== 'UNPINNED') setLockdownLost(reason);
  }, []);
  const handleLockdownRestored = useCallback(() => {
    logger.info('[SEB][subjective] lockdown restored');
    setLockdownLost(null);
  }, []);

  // Phone call during the test. Two cases:
  //   • RINGING  → incoming call (usually auto-declined). Dismissible "Continue exam" popup; no
  //                penalty. Clears on IDLE if declined.
  //   • OFFHOOK  → the call was ANSWERED anyway. Non-dismissible popup + proctoring: log it and
  //                count it toward the tab-switch threshold → auto-submit if exceeded. Once per call.
  const [callPhase, setCallPhase] = useState<ExamCallPhase | null>(null);
  const [ringDismissed, setRingDismissed] = useState(false);
  const callAnsweredRef = useRef(false);
  // Assigned later (after enforceTabAway/sendProctorAction are defined) — invoked on 'answered'.
  const onCallAnsweredRef = useRef<() => void>(() => {});
  // Open-book = no proctoring, so call-blur must NOT run there. Gate the guard's captured
  // callback via a ref (keeps its identity stable while always reading the latest `monitored`).
  const monitoredRef = useRef(exam.monitored);
  monitoredRef.current = exam.monitored;
  const handleCallStateChange = useCallback((s: 'RINGING' | 'OFFHOOK' | 'IDLE') => {
    if (!monitoredRef.current) return; // open-book / unmonitored → ignore calls (no blur, no log)
    logger.info(`[SEB][subjective] call state: ${s}`);
    if (s === 'IDLE') {
      setCallPhase(null);
      setRingDismissed(false);
      callAnsweredRef.current = false;
      return;
    }
    if (s === 'RINGING') {
      setCallPhase('ringing'); // dismissible, no penalty
      return;
    }
    setCallPhase('answered'); // OFFHOOK = answered
    onCallAnsweredRef.current();
  }, []);

  // Mid-test permission watchdog — block the exam if the student revokes call detection /
  // ringer-silencing permission after the pre-flight passed. (Subjective's recordProctorAction
  // has no catalog code for this, so it's logged locally; the blocking overlay is the enforcement.)
  // Only watch mid-exam permissions (phone-state / DND) for a MONITORED test. Open-book is
  // unmonitored — we never ask for these up front (pre-flight is skipped), so we must not block
  // mid-exam demanding them either.
  const permWatch = useExamPermissionWatch(screen === 'test' && exam.monitored, (perm) => {
    // No dedicated catalog code for a revoked permission → warningIssued, with WHICH permission
    // it was in extra_details.
    reportProctorEventRef.current(
      'warningIssued',
      perm === 'DND'
        ? PROCTOR_DETAIL.permissionRevokedDnd
        : PROCTOR_DETAIL.permissionRevokedPhoneState,
    );
    logger.info(
      `[SEB][subjective] permission revoked mid-exam: ${perm} → blocking + warningIssued`,
    );
  });
  // Same rule as the objective exam: no pin prompt while the test is finishing, or the student
  // could confirm it after we've moved to the receipt and get pinned there. `finalizing` covers
  // every submit path (manual / timer / faculty-ended); mirroring it into a ref keeps this
  // callback stable (the guard captures config once, on mount).
  const finalizingRef = useRef(false);
  finalizingRef.current = finalizing;
  // `facultyEndedRef` is checked too: forceFacultyEnd (faculty ended the test / removed the
  // student over realtime) goes STRAIGHT to the receipt without ever setting `finalizing`, so
  // that path would otherwise still look "not ending" to the guard.
  const isExamEnding = useCallback(() => finalizingRef.current || facultyEndedRef.current, []);

  // ── Force full screen: split-screen / multi-window is a violation ──
  // Prevention is enforced NATIVELY (Android resizeableActivity=false / iOS
  // UIRequiresFullScreen — the OS won't let a force-fullscreen test go split-screen). This is
  // the in-app BACKSTOP for any device/edge case the OS block misses: block the answer sheet
  // until the student returns to full screen, and record a full-screen-exit proctor event once
  // per episode. Gated on force_fullscreen; refs keep handleViolation stable (the guard captures
  // config once on mount).
  const [splitScreen, setSplitScreen] = useState(false);
  const forceFullscreenRef = useRef(exam.forceFullscreen);
  forceFullscreenRef.current = exam.forceFullscreen;
  const fullScreenReportedRef = useRef(false);
  const reportFullScreenRef = useRef<() => void>(() => {});

  const handleViolation = useCallback((v: Violation) => {
    logger.info(`[SEB][subjective] violation: ${v.type}`);
    // FULL-FIDELITY record — unthrottled, undeduped, with the SDK's own description/metadata.
    // The proctor API keeps one event per code per throttle window, so this is the only
    // complete, durable trace of what the device actually reported during the attempt.
    datadog.rum.addAction('proctor_violation', {
      type: v.type,
      severity: v.severity,
      description: v.description,
      metadata: safeViolationMeta(v.metadata),
      flow: 'subjective',
    });
    if (v.type === 'APP_BACKGROUNDED') {
      reportTabRef.current();
    } else if (v.type === 'SPLIT_SCREEN_DETECTED' && forceFullscreenRef.current) {
      setSplitScreen(true);
      reportFullScreenRef.current();
    } else if (v.type === 'PHONE_CALL_DETECTED') {
      // Handled via handleCallStateChange (distinguishes a ringing call from an ANSWERED one) —
      // skip here to avoid double logging.
    } else {
      // Every OTHER SDK violation → its proctoring_events catalog code (or warningIssued), so
      // nothing detected on device is silently dropped from the proctoring log.
      const code = VIOLATION_EVENT[v.type];
      // The ViolationType itself IS the detail token — ~23 of these map onto `warningIssued`.
      if (code) reportProctorEventRef.current(code, v.type);
    }
  }, []);

  // [SEB] One-time trace of the resolved proctoring config for this test (prints to the Metro
  // terminal). Grep the device log for "[SEB]" to follow the whole exam-guard lifecycle.
  useEffect(() => {
    logger.info(
      `[SEB][subjective] guard config → openBook=${exam.openBook} monitored=${exam.monitored} ` +
        `disableKiosk=${!exam.lockTab} lockTab=${exam.lockTab} ` +
        `forceFullscreen=${exam.forceFullscreen} tabThreshold=${exam.tabSwitchThreshold} ` +
        `disableCopyPaste=${exam.disableCopyPaste} mode=${exam.mode}`,
    );
  }, [
    exam.openBook,
    exam.monitored,
    exam.lockTab,
    exam.forceFullscreen,
    exam.tabSwitchThreshold,
    exam.disableCopyPaste,
    exam.mode,
  ]);
  // Pre-flight failures the app can resolve in-place by opening the right OS prompt/settings
  // (all Android; the library no-ops them on iOS, and iOS never raises these codes). The student
  // grants, returns, and taps "Retry check". Everything else stays instruction-only. Mirrors the
  // objective IntroScreen. NOTE: CALL_SCREENING_ROLE_MISSING is intentionally NOT handled — the
  // call-screening role is disabled for Play/regular-use reasons, so pre-flight never raises it.
  // grantLabel's keys ARE the resolvable set — a code here gets a grant button (see handleGrant).
  const grantLabel: Record<string, string> = {
    DEVICE_ADMIN_OFF: 'Grant Device Admin',
    DND_ACCESS_MISSING: 'Allow Do Not Disturb access',
    PHONE_STATE_MISSING: 'Allow phone access',
  };

  // Status bar ICON style: light icons for the plum instructions hero; dark icons for
  // every other screen (test / receipt / results all have white headers). The bar is
  // transparent (edge-to-edge) — each screen's own header paints behind it. Driven by
  // the internal screen state, so it stays correct across the flow.
  useEffect(() => {
    const plum = screen === 'instructions';
    SystemBars.setStyle({ statusBar: plum ? 'light' : 'dark' });
  }, [screen]);

  // Keep the screen awake for the WHOLE subjective flow (instructions → test → receipt),
  // releasing only when the student LEAVES the module (this screen unmounts, i.e. after a real
  // touch like "Back to dashboard"). Doing it per-test instead would release the wake lock the
  // instant the test ends; after a long stretch with no touches (e.g. an auto-submit) Android
  // then re-checks the idle timer and locks the screen immediately. Shared hook — same as the
  // objective/adaptive exams (they pass `true` too).
  useKeepScreenAwake(true, 'subjective-flow');

  // iOS: the interactive swipe-back gesture is blocked for the whole Subjective route STATICALLY
  // in routes.tsx (options={{ gestureEnabled: false }}) — so a student can't exit the assessment
  // by swiping from the left edge. It's static (not a dynamic navigation.setOptions here) because
  // react-native-screens doesn't reliably apply a runtime gestureEnabled change to the native pop
  // gesture, which is why the earlier dynamic fix didn't hold. Every sub-screen has its own Back
  // button, so no navigation is lost. (⚠️ Android hardware back is handled by the exam guard.)

  // Per-question stopwatch (per-Q mode). `qShownAt` is declared above (the timer math needs
  // it). Time is SENT whenever the student leaves a question — Save & next, Previous, or a
  // palette jump — via leaveCurrentQuestion, which also resets the clock at report time. This
  // effect is the backstop for any other path that changes the shown question.
  useEffect(() => {
    qShownAt.current = Date.now();
  }, [qi]);

  // End-of-test thresholds SCALED to the total duration, so they work for a 2-hour test
  // AND a 1-minute one (a fixed "5 min" would fire at the very start of a short test).
  // Warn at 20% remaining (capped at 5 min); red timer at 10% remaining (capped at 2 min).
  const totalSecs = Math.max(1, exam.durationMin * 60);
  const warnAtSecs = Math.min(300, Math.max(1, Math.round(totalSecs * 0.2)));
  const redAtSecs = Math.min(120, Math.round(totalSecs * 0.1));

  // Whole-test countdown; auto-submit (type 1 = timer expired) at 0.
  useEffect(() => {
    if (screen !== 'test') return;
    if (secs <= 0) {
      if (mode === 'perq') void finalizePerQ(SubmissionType.timerExpired);
      else void finalizeBulk(SubmissionType.timerExpired);
      return;
    }
    // One-time heads-up near the end so the student can wrap up before auto-submit. The
    // threshold and message reflect how much time is ACTUALLY left (accurate for both a
    // 5-min warning on a long test and a few-seconds warning on a very short one). The red
    // timer (≤ redAtSecs) is the final urgency cue. Non-blocking toast — never steals time.
    if (!warned5.current && secs <= warnAtSecs) {
      warned5.current = true;
      showToast(`Only ${fmt(secs)} left — review and submit before the timer ends.`);
    }
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, secs]);

  // Timer accuracy across backgrounding: the setTimeout countdown is throttled/paused while
  // the app is in the background, so it under-counts elapsed time. On returning to the
  // foreground, recompute the remaining time from the IN-MEMORY wall-clock deadline (Date.now-
  // based) so the timer reflects real elapsed time (and auto-submits if it ran out while away).
  useEffect(() => {
    if (screen !== 'test') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const deadline = deadlineRef.current;
      if (deadline == null) return;
      setSecs(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    });
    return () => sub.remove();
  }, [screen]);

  // Elapsed-time reporting while the student is in the test screen (BOTH modes): a delta every
  // TIME_REPORT_MS (web uses 30 s) + one when the app leaves the foreground, so a kill loses at
  // most the time since then. The timer is read from the server on every open, so this is what
  // keeps that value honest. reportElapsedTime only touches refs + the stable ledger.
  useEffect(() => {
    if (screen !== 'test') return undefined;
    const id = setInterval(() => void reportElapsedTime(), TIME_REPORT_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') void reportElapsedTime();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, mode]);

  const backHome = (): void => navigation.goBack();

  // Upload rules differ by mode: per-question allows the broad set (PDF/DOCX/PNG/
  // JPG/JPEG, 10 MB); combined (bulk) uses the faculty-configured one_go rules
  // (PDF-only). Used for both validation and the on-screen hints.
  const rulesFor = (
    kind: 'perq' | 'bulk',
  ): { formats: string[]; maxSizeMB: number; maxFiles: number } =>
    kind === 'bulk'
      ? {
          formats: exam.upload.formats,
          maxSizeMB: exam.upload.maxSizeMB,
          maxFiles: exam.upload.maxFiles,
        }
      : { formats: PERQ_FORMATS, maxSizeMB: PERQ_MAX_SIZE_MB, maxFiles: PERQ_MAX_FILES };

  // Validate a picked file against the mode's rules; returns an error message to
  // show, or null when acceptable.
  const uploadError = (file: PickedFile, kind: 'perq' | 'bulk'): string | null => {
    const { formats, maxSizeMB } = rulesFor(kind);
    const allowed = formats.map((f) => f.toLowerCase());
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (allowed.length > 0 && !allowed.includes(ext)) {
      logger.info(
        `[subjective] rejected pick name="${file.name}" ext="${ext}" allowed=${JSON.stringify(allowed)}`,
      );
      return `Only ${formats.join(', ')} files are allowed.`;
    }
    if (file.sizeBytes != null && file.sizeBytes > maxSizeMB * 1024 * 1024) {
      return `Each file must be under ${maxSizeMB} MB.`;
    }
    return null;
  };

  // Route a picked file to its target: a per-question attachment (multiple allowed)
  // or the bulk list. Both validate format + size against the mode's rules so a
  // file the backend would reject is blocked up front rather than failing at submit.
  const handlePicked = (kind: 'perq' | 'bulk', file: PickedFile): void => {
    const err = uploadError(file, kind);
    if (err) {
      showToast(err);
      return;
    }
    // Block re-attaching a file that's already in this target. Same-named files also COLLIDE
    // server-side (stored at {roll}/{question_id}/{filename} → the second overwrites the first),
    // so also check the question's already-UPLOADED files by name — after a save they're shown
    // as saved URLs, not local picks, so isSameFile alone wouldn't see them.
    const existing = kind === 'bulk' ? bulkAttachments : (attachments[qi] ?? []);
    const uploadedNames =
      kind === 'bulk'
        ? []
        : (savedUrls[qi] ?? []).map((u, i) => savedFileLabel(u, i).toLowerCase());
    if (
      existing.some((f) => isSameFile(f, file)) ||
      uploadedNames.includes(file.name.toLowerCase())
    ) {
      showToast('That file is already attached.');
      return;
    }
    if (kind === 'bulk') {
      setBulkAttachments((b) => [...b, file]);
    } else {
      // Count already-uploaded (saved) files toward the per-question limit too.
      const savedCount = savedUrls[qi]?.length ?? 0;
      if (savedCount + (attachments[qi]?.length ?? 0) >= PERQ_MAX_FILES) {
        showToast(`You can attach up to ${PERQ_MAX_FILES} files per question.`);
        return;
      }
      setAttachments((f) => f.map((arr, i) => (i === qi ? [...arr, file] : arr)));
    }
  };

  // Open the attach chooser sheet. Dismiss the keyboard FIRST so the bottom sheet isn't
  // hidden behind it when the answer field was focused (was: options appeared off-screen).
  const openAttach = (kind: 'perq' | 'bulk'): void => {
    Keyboard.dismiss();
    setAttachKind(kind);
  };

  // Open a picker source for the current target, then close the chooser sheet.
  const chooseSource = (source: AttachSource): void => {
    const kind = attachKind;
    setAttachKind(null);
    if (kind) {
      pickAttachment(
        source,
        (file) => handlePicked(kind, file),
        rulesFor(kind).formats,
        proctor.runTrusted,
      );
    }
  };

  // Chooser options for the mode. Camera/gallery only appear when the allowed
  // formats include an image type — e.g. a PDF/DOCX-only combined upload offers
  // "Browse files" alone (no point capturing a photo it would reject).
  const attachSources = (
    kind: 'perq' | 'bulk',
  ): { src: AttachSource; Icon: typeof Icon.file; label: string }[] => {
    const formats = rulesFor(kind).formats.map((f) => f.toLowerCase());
    const allowImages = ['png', 'jpg', 'jpeg'].some((x) => formats.includes(x));
    const opts: { src: AttachSource; Icon: typeof Icon.file; label: string }[] = [];
    if (allowImages) {
      opts.push({ src: 'camera', Icon: Icon.camera, label: 'Take a photo' });
      opts.push({ src: 'gallery', Icon: Icon.photo, label: 'Choose from gallery' });
    }
    opts.push({ src: 'files', Icon: Icon.file, label: 'Browse files' });
    return opts;
  };

  // Whether the chooser for this kind offers camera/gallery (i.e. an image format is allowed).
  // Drives the dropzone label + icon so a PDF-only combined (bulk) upload reads "Browse files"
  // instead of "Take a photo or browse files" — the chooser won't even offer a camera there.
  const kindAllowsImages = (kind: 'perq' | 'bulk'): boolean =>
    ['png', 'jpg', 'jpeg'].some((x) =>
      rulesFor(kind)
        .formats.map((f) => f.toLowerCase())
        .includes(x),
    );

  // Open an attached file in the in-app viewer so the student can verify it —
  // stays inside the app (no OS share sheet, no tab-switch flag), image/PDF/etc.
  const openAttachment = (file: PickedFile): void =>
    setViewTarget({ uri: file.uri, name: file.name });
  // Open an already-uploaded file (remote URL) from a resumed attempt.
  const openSavedFile = (url: string): void => setViewTarget({ uri: url });

  const enterTest = (m: AnswerMode): void => {
    // Resume → jump straight to the first unsaved question; fresh → start at Q1.
    const firstUnsaved = saved.findIndex((v) => !v);
    const startQi = exam.resume && firstUnsaved !== -1 ? firstUnsaved : 0;
    setMode(m);
    setQi(startQi);
    // Reset the per-question clock BEFORE resolving the remaining — resolveRemainingSecs
    // subtracts "time on the current question", which must be 0 as this attempt begins.
    qShownAt.current = Date.now();
    setSecs(resolveRemainingSecs());
    startEpoch.current = Date.now();
    enforcedRef.current = false;
    // Arm the 5-min warning fresh for this attempt (fires when secs first hits ≤ 300, or
    // immediately if a resume begins with under 5 minutes left).
    warned5.current = false;
    setScreen('test');
  };

  // Run the exam-guard pre-flight and return the ACTIONABLE failures. Shared by startTest and the
  // auto-refresh-on-foreground effect below, so both apply the same filtering.
  //  • SIRI_CHECK (iOS) is dropped — the library pushes it UNCONDITIONALLY (no API to read Siri's
  //    state), so it always "fails" and could never be cleared; it's an honor-system reminder,
  //    not a verifiable gate. Guided Access (the real, detectable iOS lock) still gates.
  //  • READ_PHONE_STATE (Android) is a standard runtime permission the library doesn't grant, so
  //    it's checked app-side and folded in (powers incoming-call detection during the exam).
  const collectPreflightFailures = useCallback(async (): Promise<PreFlightFailure[]> => {
    const result = await runPreFlightCheck();
    const failures = result.failures.filter((f) => f.code !== 'SIRI_CHECK');
    if (Platform.OS === 'android' && !(await hasReadPhoneState())) {
      failures.push({
        code: 'PHONE_STATE_MISSING',
        message: 'Phone permission is not granted',
        instruction:
          'Needed to detect incoming calls during the exam so they can be flagged. Tap Allow.',
      });
    }
    return failures;
  }, []);

  // Run the pre-flight (device requirements + Device Admin) BEFORE entering the test — same gate
  // as the coding/objective assessments.
  const startTest = (m: AnswerMode): void => {
    if (preflightChecking) return;
    pendingModeRef.current = m;
    // The pre-flight exists to satisfy the KIOSK lock's requirements (Device Admin + device
    // checks), so run it ONLY when the test actually LOCKS the app to itself (lock_tab). Open
    // book AND a merely-monitored test (Standard mode) skip it — they never pin, so demanding
    // Device Admin for them would nag for a permission they never use (and block entry if it's
    // declined, and — once granted — let the kiosk guard re-trigger Android's "App is pinned"
    // prompt forever). Tab-switch monitoring still runs for monitored tests (the guard's
    // AppState detection needs no permission); screenshot-blocking always applies.
    if (!exam.lockTab) {
      enterTest(m);
      return;
    }
    setPreflightChecking(true);
    void collectPreflightFailures()
      .then((failures) => {
        if (failures.length === 0) enterTest(m);
        else setPreflightFailures(failures);
      })
      .catch(() => enterTest(m))
      .finally(() => setPreflightChecking(false));
  };

  // Re-run the gate and refresh the modal's list so a granted requirement drops off on its own.
  // When nothing is left, enter the test straight away (using the mode the student chose, held in
  // pendingModeRef) — same outcome as tapping "Retry check" on a clean device.
  const recheck = useCallback(async (): Promise<void> => {
    if (rechecking.current) return;
    rechecking.current = true;
    try {
      const failures = await collectPreflightFailures();
      if (failures.length === 0) {
        setPreflightFailures([]);
        const m = pendingModeRef.current;
        if (m) enterTest(m);
      } else {
        setPreflightFailures(failures);
      }
    } catch {
      /* transient check error — leave the current list untouched */
    } finally {
      rechecking.current = false;
    }
    // enterTest is a stable in-render closure; collectPreflightFailures is memoized.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectPreflightFailures]);

  // Fire the OS prompt/settings for a resolvable failure, then re-check so the item disappears on
  // its own. A RUNTIME permission dialog (phone) resolves its own promise when the student responds
  // — await THAT (AppState may not fire for an in-task permission dialog, which is why the item
  // used to linger). SETTINGS-based grants (DND / Device Admin) leave the app, so their re-check is
  // driven by the AppState 'active' listener below instead.
  const handleGrant = async (code: string): Promise<void> => {
    if (code === 'PHONE_STATE_MISSING' && READ_PHONE_STATE) {
      await PermissionsAndroid.request(READ_PHONE_STATE);
      await recheck();
    } else if (code === 'DND_ACCESS_MISSING') {
      requestDndAccess();
    } else if (code === 'DEVICE_ADMIN_OFF') {
      requestExamAdmin();
    }
  };

  // Auto-refresh the pre-flight failures when the student returns to the app from device Settings
  // (e.g. after granting Do Not Disturb access or enabling Device Admin). Without this a resolved
  // item lingers in the "Device check failed" popup — and its grant button stays — until the student
  // manually taps "Retry check". Only active while the popup is showing.
  useEffect(() => {
    if (preflightFailures.length === 0) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recheck();
    });
    return () => sub.remove();
  }, [preflightFailures.length, recheck]);
  const goReceipt = (): void => {
    // Attempt is over — drop the in-memory deadline AND any queued time-spent so a future
    // (re)attempt starts clean and can't inherit a stale subtraction.
    deadlineRef.current = null;
    ledger.clear();
    setFinalizing(false);
    setSubmitOpen(false);
    setPaletteOpen(false);
    setScreen('receipt');
  };

  // Show a per-question save / bulk-upload failure as a themed alert titled "Alert" (was the
  // generic global "Something went wrong"). The 400 case is the backend's similar-answer /
  // conflict detection — its message ("Conflict detected in submitted answers") is carried in
  // error.details. We own this UX (the mutations are silent) so we can both title it and keep
  // the student on the current question / block the submit. Offline is already alerted by the
  // api layer → skip it. Returns true when it showed an alert (i.e. a genuine, non-offline
  // failure the caller must NOT proceed past).
  const alertSubmitFailure = (e: unknown): boolean => {
    if (isOfflineError(e)) return false;
    const msg =
      e instanceof ApiError && typeof e.details === 'string' && e.details.trim().length > 0
        ? e.details
        : 'We couldn’t save your answer. Please review and try again.';
    showAlert(msg, undefined, 'Alert');
    return true;
  };

  // UPLOAD MODEL = WEB'S (no existing_s3_urls). Every per-question save sends the question's
  // COMPLETE file set in answer_url: the already-uploaded files (downloaded once per session via
  // downloadUploadedFile, then cached) followed by the newly picked local files. The backend
  // replaces the stored set with exactly what the request carries, so nothing kept is lost and a
  // removed file simply isn't sent. Mobile previously relied on existing_s3_urls, which the
  // backend only recently fixed — on a server without that fix the kept files were dropped while
  // web's re-uploaded ones survived (issues 25/26). Throws if an uploaded file can't be fetched,
  // so the caller blocks the save instead of silently losing that file.
  const reuploadCacheRef = useRef(new Map<string, PickedFile>());
  const buildFiles = async (kept: string[], local: PickedFile[]): Promise<PickedFile[]> => {
    const downloaded = await Promise.all(
      kept.map((url) => downloadUploadedFile(url, reuploadCacheRef.current)),
    );
    return [...downloaded, ...local];
  };
  // After a successful save the server holds exactly the kept files that were re-sent (plus the new
  // local ones, which stay in `attachments` and are re-sent on the next save — like web, which keeps
  // its File objects). Record the kept set so "was an uploaded file removed?" resets.
  const markServerKept = (idx: number, kept: string[]): void =>
    setServerUrls((s) => s.map((v, i) => (i === idx ? kept : v)));

  // Submit the CURRENT per-question answer (text as shown + any attachment), then run `after`
  // on success. `expired` (in-body 204) ends the attempt → receipt. On failure (e.g. the
  // similar-answer / conflict check) we alert and DON'T run `after`, so the student stays on
  // this question to fix it — navigation/submit never proceeds past a failed save.
  const saveCurrentQuestion = (after?: () => void): void => {
    const q = exam.questions[qi];
    if (!q?.id) {
      after?.();
      return;
    }
    const questionId = q.id;
    const savedIdx = qi;
    // Snapshot exactly what we submit, so the "answered" mark is computed from the SAVED payload
    // (not whatever the fields hold when the request settles).
    const answer = answers[qi] ?? '';
    const kept = savedUrls[qi] ?? [];
    const local = attachments[qi] ?? [];
    // Use mutateAsync (promise bound to THIS request), NOT mutate(vars, { onSuccess }). The
    // per-call onSuccess/onError are tied to the shared submitQuestion observer's CURRENT
    // mutation, so a second per-Q save fired before the first settles (rapid Save & next /
    // palette jumps) supersedes it and DROPS the first call's onSuccess — leaving `saved`
    // (→ the progress bar / "N submitted") stuck at the old count and skipping navigation.
    // That was the intermittent "0 submitted after a successful save". The awaited promise
    // always resolves for its own request, so the update is reliable.
    void (async () => {
      // 1. Re-materialise the already-uploaded files (cached after the first time) — shows the
      //    "Saving…" loader meanwhile. If one can't be fetched, block the save (alert) rather than
      //    send a set without it, which would delete it server-side.
      setPreparingUpload(true);
      let files: PickedFile[] | null = null;
      try {
        files = await buildFiles(kept, local);
      } catch (e) {
        logger.error(e, { label: 'subjective:reuploadPrepare', questionId });
        if (!isOfflineError(e)) {
          showAlert(
            'We couldn’t prepare your uploaded files to save this answer. Check your connection and try again.',
            undefined,
            'Alert',
          );
        }
      }
      setPreparingUpload(false);
      if (!files) return;
      // 2. Save the complete set (no existing_s3_urls — the backend replaces with what's sent).
      try {
        const res = await submitQuestion.mutateAsync({
          questionnaireId,
          questionId,
          answer,
          files,
        });
        if (res.expired) {
          goReceipt();
          return;
        }
        markServerKept(savedIdx, kept);
        // Mark "answered" from what was ACTUALLY saved: text / any file → answered; all cleared →
        // un-mark. So erasing an answer and saving removes the palette/progress "answered" state.
        const answered = answer.trim().length > 0 || files.length > 0;
        setSaved((s) =>
          s[savedIdx] === answered ? s : s.map((v, i) => (i === savedIdx ? answered : v)),
        );
        after?.();
      } catch (e) {
        // Genuine failure (e.g. the 400 similar-answer / conflict check): alert and DON'T run
        // `after`, so the student stays on this question to fix it. Offline is already alerted
        // by the api layer (alertSubmitFailure no-ops it).
        alertSubmitFailure(e);
      }
    })();
  };

  // Leaving the current question — Save & next, Previous, AND palette jump all go through
  // here, so every exit reports its time (the server's remaining is only as good as what it
  // has been told) and persists the answer under the same rules:
  //  • Has text/attachment → save (marks answered).
  //  • Was answered but now CLEARED → save the empty answer so the server clears it and the
  //    question is un-marked (fixes "erased the answer but it's still marked answered").
  //  • A previously-uploaded file was REMOVED → save, so the shrunken set reaches the server
  //    (the save re-sends only the kept files, so the removed one is dropped).
  //  • Untouched empty question → just move (saving empty would change nothing).
  //  • Untouched question with only kept server-side uploads → just move; there's nothing to
  //    change, and the kept files are safe (any save resends them, so they're no longer wiped).
  const leaveCurrentQuestion = (go: () => void): void => {
    const q = exam.questions[qi];
    const spent = currentQuestionSecs();
    // Reset the clock NOW: these seconds belong to the ledger from here on. Without this, a
    // failed answer-save (which leaves `qi` unchanged) would report the same window twice.
    qShownAt.current = Date.now();
    if (q?.id && spent > 0) void ledger.report(q.id, spent);
    const hasInput = (answers[qi] ?? '').trim().length > 0 || (attachments[qi]?.length ?? 0) > 0;
    const wasSaved = saved[qi] ?? false;
    const origSaved = serverUrls[qi]?.length ?? 0; // what the server holds NOW (not first load)
    const curSaved = savedUrls[qi]?.length ?? 0;
    const savedRemoved = curSaved < origSaved;
    // Was answered but is now completely empty (text cleared, no files) → save the empty answer
    // so the server clears it.
    const nowEmpty = !hasInput && curSaved === 0;
    if (hasInput || savedRemoved || (wasSaved && nowEmpty)) saveCurrentQuestion(go);
    else go();
  };

  const saveAndNext = (): void =>
    leaveCurrentQuestion(() => setQi((i) => Math.min(exam.qCount - 1, i + 1)));
  const goPrevQuestion = (): void => leaveCurrentQuestion(() => setQi((i) => Math.max(0, i - 1)));
  const goToQuestion = (i: number): void => leaveCurrentQuestion(() => setQi(i));

  // Gate a final submit on connectivity BEFORE anything tears the exam guard down. Showing the
  // "Submitting…" screen (finalizing) unmounts <ExamSessionGuard> → forceExit() → the app is
  // UNPINNED; offline the submit then fails and the guard remounts → a fresh screen-pin consent
  // prompt. Hammering submit offline repeated that loop until the student was left unpinned and
  // free to leave — issues (1)/(3). So we never enter that state for a submit we can't complete:
  //  • Online → true (safe to proceed now).
  //  • Offline + MANUAL → offline alert + abort; the student retries once back online.
  //  • Offline + AUTO (timer expired / system) → the exam is over and MUST submit, so stash the
  //    type for the reconnect effect to fire — WITHOUT unpinning. Banks the current question's
  //    elapsed time first so the offline wait isn't billed to it, and clears `finalizing` so a
  //    mid-flight drop (online at start, offline by the final submit) falls back to the pinned,
  //    guard-mounted wait instead of stranding on the unpinned "Submitting…" screen.
  const canSubmitNow = (type: SubmissionTypeValue): boolean => {
    if (isOnline()) return true;
    if (type === SubmissionType.manual) {
      showOfflineAlert();
      return false;
    }
    const q = exam.questions[qi];
    const spent = currentQuestionSecs();
    qShownAt.current = Date.now();
    if (mode === 'perq' && q?.id && spent > 0) void ledger.report(q.id, spent);
    // one_go: bank the test-level time too (no question_id) — queued while offline.
    else if (mode === 'bulk' && spent > 0) void ledger.report(null, spent);
    setFinalizing(false);
    setPendingSubmit(type);
    return false;
  };

  // ELAPSED-TIME REPORTING (both modes). `qShownAt` = "time since the last report": report that
  // delta and restart the clock. per_question → against the CURRENT question (via qiRef, since the
  // interval outlives question changes); one_go → TEST-level (question_id omitted; the backend
  // accrues it on the submission). Called every TIME_REPORT_MS, on backgrounding, and before the
  // final bulk submit (leaving a question / the per-Q final submit report on their own). Never
  // throws — a failed push is retried then queued by the ledger.
  const qiRef = useRef(qi);
  qiRef.current = qi;
  const reportElapsedTime = (): Promise<void> => {
    const spent = currentQuestionSecs();
    qShownAt.current = Date.now();
    if (spent <= 0) return Promise.resolve();
    if (mode === 'bulk') return ledger.report(null, spent);
    const id = exam.questions[qiRef.current]?.id;
    return id ? ledger.report(id, spent) : Promise.resolve();
  };

  // Bulk FINAL submit (any type): flush the last stretch of bulk time first (only when online —
  // offline, finalizeTest's gate banks it via canSubmitNow), then the normal final submit.
  const finalizeBulk = async (type: SubmissionTypeValue): Promise<void> => {
    if (isOnline()) {
      await reportElapsedTime();
      await ledger.flush();
    }
    finalizeTest(type);
  };

  // Final submission (type: 1 timer / 2 system / 3 manual). Success and `expired`
  // (in-body 204, already submitted) both end at the receipt; other errors alert.
  const finalizeTest = (type: SubmissionTypeValue): void => {
    if (!canSubmitNow(type)) return;
    setFinalizing(true);
    submitTestM.mutate(
      { questionnaireId, submissionType: type },
      {
        onSuccess: () => goReceipt(),
        onError: (err) => {
          // Back to the test so the student can retry; drop the "Submitting…" screen.
          setFinalizing(false);
          // Lost the connection mid-submit → don't strand on a generic error. Manual: alert and
          // let them retry; auto: hold and resubmit on reconnect (same as an offline start), so
          // the guard stays mounted and the student stays pinned while we wait.
          if (isOfflineError(err)) {
            if (type === SubmissionType.manual) showOfflineAlert();
            else setPendingSubmit(type);
            return;
          }
          const msg =
            err instanceof ApiError && typeof err.details === 'string'
              ? err.details
              : 'We couldn’t submit your test. Check your connection and try again.';
          showAlert(msg, undefined, 'Submission failed');
        },
      },
    );
  };

  // Per-question FINAL submit. The backend's submit logic depends on the time-spent
  // record, so always send updateSubjectiveTimespent FIRST (awaited so it lands
  // before the final submit). Save the current answer (submitSubjectiveTestQuestion)
  // only when the student typed/attached something — otherwise just finalize. This
  // also fixes the last question never being saved (it has no "Save & next").
  const finalizePerQ = async (type: SubmissionTypeValue): Promise<void> => {
    // Offline gate FIRST — never open the "Submitting…" screen (which unpins the app) for a
    // submit that can't complete. Offline manual aborts with an alert; offline auto is deferred
    // to the reconnect effect. Only proceed when we can actually finish.
    if (!canSubmitNow(type)) return;
    const q = exam.questions[qi];
    const hasInput = (answers[qi] ?? '').trim().length > 0 || (attachments[qi]?.length ?? 0) > 0;
    // A previously-uploaded file removed on this (current) question also needs persisting.
    const origSaved = serverUrls[qi]?.length ?? 0; // what the server holds NOW (not first load)
    const curSaved = savedUrls[qi]?.length ?? 0;
    const savedRemoved = curSaved < origSaved;
    const manual = type === SubmissionType.manual;
    // AUTO/timer submit → show the opaque "Submitting…" screen immediately (nothing to validate;
    // it must submit regardless of any conflict). MANUAL submit → DON'T open it yet: we validate
    // + persist the current question below while the exam guard is still mounted (pinned), so a
    // conflict (400) is caught WITHOUT the unpin→re-pin flicker the "Submitting…" screen caused
    // (SUB-S-015). The quick per-question save shows the dim "Saving…" loader over the still-pinned
    // test; only once it succeeds do we open the "Submitting…" screen (which unpins) and finalize.
    if (!manual) setFinalizing(true);
    if (q?.id) {
      // 1. Time spent FIRST — the backend's submit logic keys off updateSubjectiveTimespent.
      //    Through the ledger, so a failure is retried then queued; `report` never throws.
      const spent = Math.max(1, currentQuestionSecs());
      qShownAt.current = Date.now();
      await ledger.report(q.id, spent);
      // Drain anything still queued from earlier failures so faculty sees the real per-question
      // totals — the final submit is the last chance to heal them.
      await ledger.flush();
      // 2. If the student typed/attached anything on this (current) question — or removed a
      //    previously-uploaded file — run the same Save & Next persist and AWAIT it, so the
      //    final set reaches faculty BEFORE the final submit fires. A failed save still falls
      //    through to finalize so the test never hangs on an expired timer / auto-submit.
      if (hasInput || savedRemoved) {
        const savedIdx = qi;
        const kept = savedUrls[qi] ?? [];
        try {
          // Complete file set, web-style: re-fetched uploaded files + new picks (no
          // existing_s3_urls). A fetch failure throws into the catch below like a failed save.
          const sentFiles = await buildFiles(kept, attachments[qi] ?? []);
          const res = await submitQuestion.mutateAsync({
            questionnaireId,
            questionId: q.id,
            answer: answers[qi] ?? '',
            files: sentFiles,
          });
          if (res.expired) {
            goReceipt();
            return;
          }
          markServerKept(savedIdx, kept);
          const answered = (answers[qi] ?? '').trim().length > 0 || sentFiles.length > 0;
          setSaved((s) =>
            s[savedIdx] === answered ? s : s.map((v, i) => (i === savedIdx ? answered : v)),
          );
        } catch (e) {
          // The per-question save failed — most importantly the backend's similar-answer /
          // conflict detection (400). For a MANUAL "Submit now" / "Review & submit" this must
          // VALIDATE BEFORE SUBMITTING: block the final submit and keep the student on this
          // question to fix it. Because we haven't opened the "Submitting…" screen yet (manual
          // path), the exam guard never unmounted — the app stayed pinned, so the conflict alert
          // shows with no unpin→re-pin flicker (SUB-S-015). Auto/timer submits can't block (time's
          // up / system-driven) → fall through and finalize regardless. Offline returns silently.
          if (manual) {
            alertSubmitFailure(e);
            return;
          }
        }
      }
    }
    // 3. Validation passed (or auto-submit): open the "Submitting…" screen (manual path — this is
    //    the first unpin, now that we know the answer is accepted) and initiate the final submit.
    if (manual) setFinalizing(true);
    finalizeTest(type);
  };

  // Faculty ENDED the assessment (or removed this student) over realtime. The faculty
  // backend has ALREADY finalized it (submission type 5 = facultySubmitted, server-side),
  // so we DON'T re-submit — no submitSubjectiveTest / updateSubjectiveTimespent from here
  // (that would be redundant and would error on an already-ended test). Just surface the
  // reason and move straight to the receipt. Fires ONCE.
  const forceFacultyEnd = (note: string, variant: FacultyEndedVariant): void => {
    if (facultyEndedRef.current || finalizing) return;
    facultyEndedRef.current = true;
    setEndedVariant(variant);
    showToast(note);
    goReceipt();
  };

  // A required submit was deferred because the device was offline (see canSubmitNow). The moment
  // the network is back, run it — now canSubmitNow passes and the normal finalize proceeds
  // (opens the "Submitting…" screen, submits, → receipt). `proctor.online` is the existing
  // NetInfo subscription (active only while screen === 'test'), so we don't add a second one.
  useEffect(() => {
    // `proctor.online` (NetInfo events) is the trigger; `isOnline()` (the same snapshot
    // canSubmitNow reads) is the authoritative gate — requiring both agree prevents a re-defer
    // loop if the two momentarily disagree (e.g. a stale reading right after mount).
    if (pendingSubmit == null || !proctor.online || !isOnline()) return;
    const type = pendingSubmit;
    setPendingSubmit(null);
    if (mode === 'perq') void finalizePerQ(type);
    else void finalizeBulk(type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSubmit, proctor.online]);

  // Record a proctoring action (tab switch / full-screen exit) to the backend, resolving its
  // proctor_event_id from the getSubjectiveTest catalog (exam.proctorEventIds) by event_code.
  // If the backend didn't send a matching event, skip the report (the call would 422) rather
  // than send an invalid id. On success, reconcile the tab-switch count with the server.
  const sendProctorAction = (action: 'tab_switch' | 'full_screen'): void => {
    const proctorEventId = exam.proctorEventIds[PROCTOR_EVENT_CODE[action]];
    if (proctorEventId == null) {
      logger.warn(`[subjective] no proctor_event_id for "${action}" — skipping report`);
      return;
    }
    recordProctor.mutate(
      { questionnaireId, action, proctorEventId },
      { onSuccess: (res) => enforceProctorLimit(action, res.data) },
    );
  };

  // Report a TELEMETRY proctoring event (everything except the counted tab_switch / full_screen,
  // which go through sendProctorAction): network drop/restore, auto-submit, Guided-Access exit,
  // monitoring start, and the SDK violations mapped in VIOLATION_EVENT. The backend takes `action`
  // as a free string, so we send the catalog code itself as the action and resolve its REQUIRED
  // proctor_event_id from this test's catalog by the same code — skipping if the catalog lacks it
  // (an unknown id would 400). Suppressed entirely for unmonitored (open-book) tests, and
  // throttled per code so a chatty signal can't flood the API.
  // `extraDetails` is the canonical token saying WHICH detection/reason this was — the
  // ViolationType name for an SDK detection, or a PROCTOR_DETAIL constant. Without it the ~23
  // device detections that share `warningIssued` are indistinguishable in the server log.
  const lastProctorAtRef = useRef<Map<string, number>>(new Map());
  const reportProctorEvent = (eventCode: ProctorEventCode, extraDetails = ''): void => {
    if (!exam.monitored) return;
    const proctorEventId = exam.proctorEventIds[eventCode];
    if (proctorEventId == null) {
      logger.warn(
        `[subjective] no proctor_event_id for "${eventCode}" — skipping report (detail=${extraDetails || '-'})`,
      );
      return;
    }
    const now = Date.now();
    if (now - (lastProctorAtRef.current.get(eventCode) ?? 0) < PROCTOR_THROTTLE_MS) return;
    lastProctorAtRef.current.set(eventCode, now);
    recordProctor.mutate({ questionnaireId, action: eventCode, proctorEventId, extraDetails });
  };
  reportProctorEventRef.current = reportProctorEvent;

  // Internet drop / restore → proctoring log (networkDisconnected / networkReconnected), driven
  // off the proctoring hook's NetInfo state. Only while answering; reportProctorEvent already
  // no-ops for open book. The first render seeds prevOnline WITHOUT a report (no transition yet),
  // so we only report an actual online↔offline change.
  const prevOnlineRef = useRef(proctor.online);
  useEffect(() => {
    if (screen !== 'test' || prevOnlineRef.current === proctor.online) return;
    prevOnlineRef.current = proctor.online;
    reportProctorEvent(proctor.online ? 'networkReconnected' : 'networkDisconnected');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, proctor.online]);

  // Report a full-screen exit (split-screen) once per episode — reset when the student returns
  // to full screen (the overlay's dismiss), so a later split-screen is recorded again.
  reportFullScreenRef.current = (): void => {
    if (fullScreenReportedRef.current) return;
    fullScreenReportedRef.current = true;
    sendProctorAction('full_screen');
  };

  // Clipboard cache for the paste guard. Refreshed on test entry and when the app returns to the
  // foreground, plus (Android) via the OS clipboard-change listener. Only maintained for
  // non-open-book tests (open book allows paste).
  //
  // ⚠️ PLATFORM: on iOS 16+, READING the clipboard (getStringAsync) shows the system "Allow Paste"
  // prompt, so we must NOT attach the per-change listener there (it would prompt on every clipboard
  // change). Instead we read only on entry + foreground — the prompt then appears at most once per
  // entry/return, a bounded cost that lets us actually block SHORT pastes on iOS (SUB-S-013). In a
  // monitored exam, external clipboard content requires leaving the app (itself a logged
  // tab-switch), so a fresh read on return covers it. Android reads don't prompt, so it also gets
  // the live listener. (Open book skips all of this — paste is allowed there.)
  const clipboardRef = useRef('');
  useEffect(() => {
    if (screen !== 'test' || exam.openBook) return undefined;
    let alive = true;
    const refresh = (): void => {
      Clipboard.getStringAsync()
        .then((s) => {
          if (alive) clipboardRef.current = (s ?? '').trim();
        })
        .catch(() => {});
    };
    refresh();
    // Live clipboard-change listener: ANDROID ONLY (an iOS read prompts, so we can't read on every
    // change). Guarded: if expo-clipboard isn't in the native build yet, this throws — the entry /
    // foreground refresh + the length backstop still guard pastes.
    let clipSub: { remove: () => void } | null = null;
    if (Platform.OS === 'android') {
      try {
        clipSub = Clipboard.addClipboardListener(refresh);
      } catch {
        /* native module unavailable — the PASTE_CHAR_THRESHOLD fallback still guards pastes */
      }
    }
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => {
      alive = false;
      clipSub?.remove();
      appSub.remove();
    };
  }, [screen, exam.openBook]);

  // Answer field change with a PASTE GUARD. Paste is blocked in EVERY mode except open book (per
  // requirement — only open book allows copy/paste). `contextMenuHidden` hides the long-press
  // copy/paste menu, but the keyboard clipboard strip (Gboard/QuickType) and hardware paste bypass
  // it, so we also detect the paste here: a paste inserts a contiguous run equal to the cached
  // clipboard text in a single change. We compare the EXACT inserted run (prefix/suffix diff)
  // against the clipboard — so even a SHORT paste, and re-pasting text already in the field, is
  // caught, with no length threshold and no false positives (typing / gesture / autocorrect never
  // insert a run equal to the clipboard). The length fallback still catches a large paste when the
  // clipboard cache is unavailable/stale (e.g. an in-app copy on iOS we didn't read). Both
  // platforms now maintain the clipboard cache (see above), so the content match applies to iOS too.
  const onAnswerChange = (next: string): void => {
    const prev = answers[qi] ?? '';
    if (!exam.openBook && next !== prev) {
      const clip = clipboardRef.current;
      const inserted = insertedRun(prev, next).trim();
      const pastedClip = clip.length >= 2 && inserted === clip;
      const pastedBlock = next.length - prev.length > PASTE_CHAR_THRESHOLD;
      if (pastedClip || pastedBlock) {
        showToast('Pasting is disabled for this test.');
        return; // drop the paste — keep what was already typed
      }
    }
    // Emoji are not valid answer content — strip them from what gets stored (there's no RN prop
    // to hide the keyboard's emoji key, so we filter on input). Applies in every mode.
    const cleaned = stripEmoji(next);
    setAnswers((a) => a.map((x, i) => (i === qi ? cleaned : x)));
  };

  // Tab-switch threshold enforcement: warn as the student nears the limit, and auto-submit
  // (system) once the cumulative count EXCEEDS it. `tab_switch_threshold` = the number of switches
  // ALLOWED (matches the web app) → the student gets `threshold` free switches and auto-submit fires
  // on the NEXT one (count > threshold): threshold 2 → allow 2, submit on the 3rd. `count` is how
  // many times the student has left the test. tab_switch_threshold of 0 disables enforcement; the
  // auto-submit is guarded by enforcedRef so it fires exactly ONCE. full_screen events don't count.
  const enforceTabAway = (count: number): void => {
    const threshold = exam.tabSwitchThreshold;
    if (threshold <= 0 || enforcedRef.current) return;
    logger.info(`[SEB][subjective] tab-away ${count} / ${threshold}`);
    if (count > threshold) {
      logger.info('[SEB][subjective] tab-switch limit exceeded → auto-submit');
      enforcedRef.current = true;
      // Log the policy-driven automatic submission to the proctoring record, with WHY — every
      // auto-submit path shares the one `autoSubmitTriggered` code.
      reportProctorEvent('autoSubmitTriggered', PROCTOR_DETAIL.tabSwitchLimit);
      showAlert(
        `You've left the test ${count} times, exceeding the allowed limit of ${threshold}. Your test has been submitted automatically.`,
        undefined,
        'Test auto-submitted',
      );
      if (mode === 'perq') void finalizePerQ(SubmissionType.systemAuto);
      else void finalizeBulk(SubmissionType.systemAuto);
    } else {
      // Switches remaining before the auto-submit (which fires on switch number threshold + 1).
      const left = threshold + 1 - count;
      showToast(
        `Warning ${count}/${threshold}: leaving the test is monitored — ${left} more will auto-submit your test.`,
      );
    }
  };

  // Phone call ANSWERED → treat as a distraction: log it, then count it as a tab-away so the same
  // threshold enforcement (→ auto-submit) applies. Fires once per call episode.
  onCallAnsweredRef.current = () => {
    if (callAnsweredRef.current) return;
    callAnsweredRef.current = true;
    logger.info('[SEB][subjective] phone call answered → count as tab-away');
    reportProctorEvent('warningIssued', 'PHONE_CALL_DETECTED'); // proctoring log: call answered
    tabAwayRef.current += 1;
    enforceTabAway(tabAwayRef.current);
    sendProctorAction('tab_switch'); // server-side count (reconciles the threshold)
  };

  // Reconcile with the SERVER's cumulative count when recordProctorAction returns — the server
  // is the source of truth. The local counter (tabAwayRef) already enforced synchronously; this
  // only kicks in if the server count is HIGHER than what we've counted locally (e.g. a report
  // banked from a previous session), so enforcement still triggers.
  const enforceProctorLimit = (action: ProctorAction, data?: ProctorActionResult): void => {
    if (action !== 'tab_switch') return;
    const serverCount = data?.tab_switch_count ?? 0;
    if (serverCount > tabAwayRef.current) {
      tabAwayRef.current = serverCount;
      enforceTabAway(serverCount);
    }
  };

  // Bulk mode: upload every locally-added file via uploadSubjectiveAnswerSheet
  // (one call per file, sequentially), then finalize the test. If any upload
  // fails its error surfaces via the global popup and we stop before finalizing.
  const submitBulk = async (): Promise<void> => {
    // Bulk mode REQUIRES the combined answer file — never finalize with nothing uploaded. A sheet
    // already on the server from an earlier session (savedSheet) counts: then there may be
    // nothing new to upload and we go straight to the final submit.
    if (bulkFileCount === 0) {
      setSubmitOpen(false);
      showAlert('Please upload your answer file before submitting.');
      return;
    }
    // Offline gate before the uploads — bulk is always a MANUAL submit, so offline just alerts
    // and aborts (no guard teardown / unpin). Prevents the offline upload+finalize from tearing
    // the guard down and stranding the app unpinned.
    if (!canSubmitNow(SubmissionType.manual)) return;
    setFinalizing(true);
    try {
      for (const file of bulkAttachments) {
        await uploadSheet.mutateAsync({ questionnaireId, file });
      }
      // Report the last stretch of bulk time, then finalize (finalizeBulk never throws).
      await finalizeBulk(SubmissionType.manual);
    } catch (e) {
      // Upload failed (e.g. a conflicting file). Validate before finalizing: drop the
      // "Submitting…" screen so the student stays on the test to fix it, and alert ("Alert").
      // We stop BEFORE finalizeTest, so a bad upload never yields a completed submission.
      setFinalizing(false);
      alertSubmitFailure(e);
    }
  };

  // "Answered" = typed text OR at least one attachment (freshly picked or already
  // uploaded on a resume). An upload with no text still counts as an answer.
  const ansCount = exam.questions.filter(
    (_q, i) =>
      (answers[i] ?? '').trim().length > 0 ||
      (attachments[i]?.length ?? 0) > 0 ||
      (savedUrls[i]?.length ?? 0) > 0,
  ).length;
  const fileCount = exam.questions.reduce(
    (n, _q, i) => n + (attachments[i]?.length ?? 0) + (savedUrls[i]?.length ?? 0),
    0,
  );
  // A question counts as completed once it's answered (text, attachment, or a
  // previously-uploaded file from a resumed attempt).
  const completedCount = saved.filter(Boolean).length;

  // ── shared bits ──
  const networkBanner =
    screen === 'test' && (!proctor.online || proctor.justReconnected) ? (
      <View
        style={[
          styles.netBanner,
          { backgroundColor: proctor.online ? ST.successSoft : ST.dangerSoft },
        ]}
      >
        {proctor.online ? (
          <Icon.wifi size={14} color={ST.success} />
        ) : (
          <Icon.wifiOff size={14} color={ST.danger} />
        )}
        <Text style={[styles.netText, { color: proctor.online ? ST.successInk : ST.danger }]}>
          {proctor.online ? 'Back online' : 'No internet — reconnect to save & submit your answers'}
        </Text>
      </View>
    ) : null;

  // LOCKDOWN LOST — blocking, no dismiss. Clears itself via onLockdownRestored once the guard
  // sees the lockdown back in force. Rendered ABOVE the tab-switch blur (it outranks it).
  const lockdownOverlay = lockdownLost ? (
    <View style={styles.blur}>
      <View style={styles.blurCard}>
        <View style={styles.blurIcon}>
          <Icon.shield size={26} color={ST.danger} />
        </View>
        <Text style={styles.blurTitle}>Exam lock removed</Text>
        <Text style={styles.blurBody}>
          {lockdownLost === 'GUIDED_ACCESS_OFF'
            ? 'Guided Access was turned off. Triple-click the side button and tap Start to turn it back on — your test stays paused until then.'
            : 'Screen pinning permission was removed, so this test can no longer be locked. Enable it to continue — your test stays paused until then.'}
        </Text>
        {/* ⚠️ PLATFORM: iOS-only — show HOW to restart Guided Access (GUIDED_ACCESS_OFF is iOS-only). */}
        {Platform.OS === 'ios' && lockdownLost === 'GUIDED_ACCESS_OFF' ? (
          <View style={styles.blurGuide}>
            <GuidedAccessGuide variant="start" />
          </View>
        ) : null}
        {Platform.OS === 'android' && lockdownLost === 'DEVICE_ADMIN_OFF' ? (
          <Touchable
            accessibilityLabel="Enable screen pinning"
            onPress={() => requestExamAdmin()}
            style={styles.blurBtn}
          >
            <Text style={styles.blurBtnText}>Enable</Text>
          </Touchable>
        ) : null}
      </View>
    </View>
  ) : null;

  // PHONE CALL active — blocking, no dismiss. Clears itself when the call ends (IDLE).
  const callOverlay =
    callPhase && !(callPhase === 'ringing' && ringDismissed) ? (
      <ExamCallOverlay
        phase={callPhase}
        onContinue={callPhase === 'ringing' ? () => setRingDismissed(true) : undefined}
      />
    ) : null;

  // REQUIRED PERMISSION revoked mid-test — blocking + re-grant, clears once restored.
  const permOverlay = permWatch.lost ? (
    <View style={styles.blur}>
      <View style={styles.blurCard}>
        <View style={styles.blurIcon}>
          <Icon.shield size={26} color={ST.danger} />
        </View>
        <Text style={styles.blurTitle}>Permission turned off</Text>
        <Text style={styles.blurBody}>
          {permWatch.lost === 'PHONE_STATE'
            ? 'Phone permission was turned off — it detects calls during the exam. Turn it back on to continue.'
            : 'Do Not Disturb access was turned off — it keeps calls silent during the exam. Turn it back on to continue.'}
        </Text>
        <Touchable
          accessibilityLabel="Enable permission"
          onPress={permWatch.regrant}
          style={styles.blurBtn}
        >
          <Text style={styles.blurBtnText}>Enable</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  const blurOverlay = proctor.blurred ? (
    <View style={styles.blur}>
      <View style={styles.blurCard}>
        <View style={styles.blurIcon}>
          <Icon.shield size={26} color={ST.warning} />
        </View>
        <Text style={styles.blurTitle}>Return to your test</Text>
        <Text style={styles.blurBody}>
          Leaving the test is monitored and logged. Close any other app or end any ongoing call,
          then resume to continue.
        </Text>
        <Touchable accessibilityLabel="Resume test" onPress={proctor.resume} style={styles.blurBtn}>
          <Text style={styles.blurBtnText}>Resume test</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  // Force-full-screen violation: split-screen / multi-window detected. Blocks the sheet until
  // the student returns to full screen. Dismiss resets the report guard so a later episode is
  // recorded again; if they're still split, the SDK's next poll re-raises it and this returns.
  const splitScreenOverlay = splitScreen ? (
    <View style={styles.blur}>
      <View style={styles.blurCard}>
        <View style={styles.blurIcon}>
          <Icon.shield size={26} color={ST.danger} />
        </View>
        <Text style={styles.blurTitle}>Return to full screen</Text>
        <Text style={styles.blurBody}>
          This test must stay full screen. Split-screen and multi-window are not allowed and are
          logged. Close the other window, then continue.
        </Text>
        <Touchable
          accessibilityLabel="I'm back in full screen"
          onPress={() => {
            fullScreenReportedRef.current = false;
            setSplitScreen(false);
          }}
          style={styles.blurBtn}
        >
          <Text style={styles.blurBtnText}>Continue</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  // PENDING SUBMIT — the timer ended (or an auto-submit fired) while the device was offline, so
  // we're holding here until the network returns to submit (see canSubmitNow + the reconnect
  // effect). Rendered INSIDE <ExamSessionGuard> below, so the app stays pinned while we wait.
  // Blocking, no dismiss; suppressed once `finalizing` takes over (the submit is actually running).
  const reconnectOverlay =
    pendingSubmit != null && !finalizing ? (
      <View style={styles.blur}>
        <View style={styles.blurCard}>
          <ActivityIndicator size="large" color={PRIMARY.solid} style={{ marginBottom: 14 }} />
          {/* Title was "Time's up" — misleading, since this overlay also covers a proctor
            auto-submit, and the real blocker is being offline, not the timer (SUB-S-016). */}
          <Text style={styles.blurTitle}>Waiting for connection</Text>
          <Text style={styles.blurBody}>
            You&apos;re offline. Your assessment will be submitted automatically as soon as the
            connection is back — please stay on this screen.
          </Text>
        </View>
      </View>
    ) : null;

  const examTop = (sub: string, withPalette: boolean): JSX.Element => {
    const low = secs <= redAtSecs;
    // Per-question mode: bar = ANSWERED (saved) questions / total, so it only advances
    // when a question is actually answered — NOT when the student just navigates between
    // questions (palette jump / next / prev). Bulk mode: bar = files added / max files.
    const progress = withPalette
      ? Math.round((completedCount / Math.max(1, exam.qCount)) * 100)
      : Math.round((bulkFileCount / Math.max(1, exam.upload.maxFiles)) * 100);
    return (
      <View style={[styles.examTop, { paddingTop: insets.top + 10 }]}>
        <View style={styles.etRow1}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.etTitle} numberOfLines={1}>
              {exam.title}
            </Text>
            <Text style={styles.etSub} numberOfLines={1}>
              {sub}
            </Text>
          </View>
          <View style={[styles.timer, low ? { backgroundColor: ST.dangerSoft } : null]}>
            <Icon.clock size={13} color={low ? ST.danger : T.muted} />
            <Text style={[styles.timerText, { color: low ? ST.danger : T.ink }]}>{fmt(secs)}</Text>
          </View>
        </View>
        <View style={styles.etRow2}>
          <Text style={styles.etQn}>
            {/* ANSWERED count (same source as the progress bar beside it) — NOT the current
                position, so it doesn't change when the student moves between questions (SUB
                issue 16). The current position is in the subtitle ("Question x of y"). */}
            {withPalette ? `Q ${completedCount} / ${exam.qCount}` : 'Single-file submission'}
          </Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${progress}%` }]} />
          </View>
          {withPalette ? (
            <Touchable
              accessibilityLabel="Question palette"
              onPress={() => setPaletteOpen(true)}
              style={styles.paletteBtn}
            >
              <Icon.grid size={15} color={T.muted} />
            </Touchable>
          ) : null}
        </View>
      </View>
    );
  };

  // ════════ SUBMITTING ════════
  // The whole assessment is being finalized (auto-submit at timer end, proctor auto-submit,
  // or manual submit). Show a clean OPAQUE screen so the test / "Resume assessment" screen
  // isn't visible dimmed behind the loader. Wins over every other screen state.
  if (finalizing) {
    return (
      <View style={styles.root}>
        <Loader
          label="Submitting your assessment…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }

  // ════════ INSTRUCTIONS ════════
  if (screen === 'instructions') {
    const stats = [
      { I: Icon.docs, l: 'Questions', v: String(exam.qCount) },
      { I: Icon.clock, l: 'Duration', v: `${exam.durationMin} min` },
      { I: Icon.target, l: 'Total marks', v: String(exam.totalMarks) },
      { I: Icon.zap, l: 'Type', v: 'Subjective' },
    ];
    return (
      <View style={styles.root}>
        {/* iOS: leaving this page with Guided Access still on (e.g. Back after the pre-flight)
            shows the app-wide "Turn off Guided Access" page. Inert on Android. */}
        <GuidedAccessIntroMarker />
        {/* Pay the WebView engine's one-time cold-start HERE, while the student reads — not on the
            first math question mid-exam (that froze the app for ~1–2 s). Invisible, 1×1. */}
        <WebViewPrewarm />
        <ScrollView>
          <View
            style={[styles.gradHead, { paddingTop: insets.top + 14 }]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setHeroSize((pp) =>
                pp.w === width && pp.h === height ? pp : { w: width, h: height },
              );
            }}
          >
            <HeroBg width={heroSize.w} height={heroSize.h} />
            <View style={styles.headRow}>
              <Touchable accessibilityLabel="Back" onPress={backHome} style={styles.gradBack}>
                <Icon.back size={18} color="#fff" />
              </Touchable>
              <View>
                <Text style={styles.eyebrow}>Subjective Test</Text>
                <Text style={styles.eyebrowSub}>{exam.course}</Text>
              </View>
            </View>
            <Text style={styles.gradEyebrow}>ASSESSMENT</Text>
            <Text style={styles.gradTitle}>{exam.title}</Text>
          </View>
          <View style={styles.pad}>
            <View style={styles.statGrid}>
              {stats.map((st) => (
                <View key={st.l} style={styles.stat}>
                  <View style={styles.row1}>
                    <st.I size={14} color={PRIMARY.solid} />
                    <Text style={styles.statL}>{st.l.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.statV}>{st.v}</Text>
                </View>
              ))}
            </View>
            {/* Upload requirements apply only to one_go (combined-file) submission. */}
            {exam.mode === 'bulk' ? (
              <View style={[styles.card, { marginTop: 12 }]}>
                <Text style={styles.cardEyebrow}>UPLOAD REQUIREMENTS</Text>
                <View style={styles.pillRow}>
                  {exam.upload.formats.map((f) => (
                    <View key={f} style={styles.pillOrange}>
                      <Text style={styles.pillOrangeText}>{f}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.cardNote}>
                  {exam.upload.maxFiles === 1 ? '1 file' : `Up to ${exam.upload.maxFiles} files`} ·
                  max {exam.upload.maxSizeMB} MB each
                </Text>
              </View>
            ) : null}
            <View style={[styles.card, { marginTop: 12 }]}>
              <Text style={styles.cardEyebrow}>SECTIONS</Text>
              {exam.sections.map((sec, i) => (
                <View
                  key={sec.n}
                  style={[styles.secRow, i < exam.sections.length - 1 ? styles.secRowBorder : null]}
                >
                  <View style={styles.num}>
                    <Text style={styles.numText}>{i + 1}</Text>
                  </View>
                  <View style={styles.secBody}>
                    <Text style={styles.secT}>{sec.n}</Text>
                    {/* Part instructions (SUB issue 32) — straight from the API
                        (sections[].instructions); '' → nothing rendered. */}
                    {sec.instructions ? (
                      <Text style={styles.secIns}>{sec.instructions}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.secR}>{sec.range}</Text>
                </View>
              ))}
            </View>
            <View style={styles.insHead}>
              <Text style={styles.insH2}>Instructions</Text>
              <Text style={styles.insEb}>· read before you start</Text>
            </View>
            {exam.instructions.map((t, i) => (
              <View key={i} style={styles.insCard}>
                <View style={styles.numSm}>
                  <Text style={styles.numSmText}>{i + 1}</Text>
                </View>
                <Text style={styles.insTx}>{t}</Text>
              </View>
            ))}
            {exam.monitored ? (
              <View style={styles.warnBanner}>
                <Icon.shield size={18} color={ST.warning} />
                <Text style={styles.warnTx}>
                  This is a monitored, full-screen exam. Tab switches, focus loss and network drops
                  are logged. Repeated violations flag your attempt for review.
                </Text>
              </View>
            ) : (
              // Open-book / proctoring off — no monitoring, so don't imply otherwise.
              <View
                style={[styles.warnBanner, { backgroundColor: T.surfaceAlt, borderColor: T.line }]}
              >
                <Icon.info size={18} color={T.muted} />
                <Text style={styles.warnTx}>
                  This is an open-book assessment — tab switches and focus changes aren&apos;t
                  monitored. Just submit before the timer ends.
                </Text>
              </View>
            )}
            <Touchable
              accessibilityLabel="Agree"
              onPress={() => setAgreed((v) => !v)}
              style={styles.agree}
            >
              <View
                style={[
                  styles.checkbox,
                  agreed ? { backgroundColor: PRIMARY.solid, borderWidth: 0 } : null,
                ]}
              >
                {agreed ? <Icon.check size={13} color="#fff" strokeWidth={2.4} /> : null}
              </View>
              <Text style={styles.agreeTx}>
                {exam.monitored
                  ? "I've read the instructions and agree to take this exam in full-screen, monitored mode."
                  : "I've read the instructions and agree to take this exam."}
              </Text>
            </Touchable>
          </View>
        </ScrollView>
        <View style={[styles.stickyCta, { paddingBottom: insets.bottom + 13 }]}>
          <Touchable
            accessibilityLabel={exam.resume ? 'Resume assessment' : 'Start assessment'}
            disabled={!agreed || preflightChecking || !netConnected}
            // Skip the mode picker — submission_mode decides the answer mode. Blocked offline:
            // entering the exam needs the network (session/save/submit) and, in kiosk mode,
            // shouldn't pin the device while offline.
            onPress={() => agreed && netConnected && startTest(exam.mode)}
            style={[
              styles.startBtn,
              { opacity: agreed && !preflightChecking && netConnected ? 1 : 0.4 },
            ]}
          >
            <Icon.play size={15} color="#fff" />
            <Text style={styles.startText}>
              {preflightChecking
                ? 'Checking device…'
                : !netConnected
                  ? 'No internet connection'
                  : exam.resume
                    ? 'Resume assessment'
                    : 'Start assessment'}
            </Text>
          </Touchable>
        </View>

        {/* Exam-guard pre-flight failures — resolve device requirements before entry. */}
        {/* ⚠️ PLATFORM: statusBarTranslucent (Android-only, no-op on iOS) makes the modal draw
          UNDER the status bar so its dim scrim covers the WHOLE screen. Without it, under
          edge-to-edge the Android modal starts below the status bar, leaving the top strip (the
          sections list) undimmed behind the popup. */}
        <Modal
          visible={preflightFailures.length > 0}
          transparent
          statusBarTranslucent
          animationType="fade"
          onRequestClose={() => setPreflightFailures([])}
        >
          <View style={styles.pfOverlay}>
            <View style={styles.pfSheet}>
              <Text style={styles.pfTitle}>Device check failed</Text>
              <Text style={styles.pfSub}>
                Resolve{' '}
                {preflightFailures.length === 1
                  ? 'the issue'
                  : `these ${preflightFailures.length} issues`}{' '}
                before starting the test.
              </Text>
              <ScrollView style={styles.pfList} showsVerticalScrollIndicator={false}>
                {preflightFailures.map((f) =>
                  // ⚠️ PLATFORM: iOS-only — GUIDED_ACCESS_OFF is only ever raised on iOS. It gets
                  // the guided two-step setup (Open Settings + animated walk-through) under a normal
                  // issue row instead of a one-line instruction. Android failures render as before.
                  Platform.OS === 'ios' && f.code === 'GUIDED_ACCESS_OFF' ? (
                    <View key={f.code} style={styles.pfItem}>
                      <View style={styles.pfDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pfMsg}>Guided Access is not started</Text>
                        <View style={styles.pfGuided}>
                          <GuidedAccessSetupPanel onStarted={() => void recheck()} />
                        </View>
                      </View>
                    </View>
                  ) : (
                    <View key={f.code} style={styles.pfItem}>
                      <View style={styles.pfDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pfMsg}>{preflightText(f).message}</Text>
                        <Text style={styles.pfInstruction}>{preflightText(f).instruction}</Text>
                        {grantLabel[f.code] ? (
                          <Touchable
                            onPress={() => void handleGrant(f.code)}
                            style={styles.pfGrantBtn}
                          >
                            <Text style={styles.pfGrantTx}>{grantLabel[f.code]}</Text>
                          </Touchable>
                        ) : null}
                      </View>
                    </View>
                  ),
                )}
              </ScrollView>
              <View style={styles.pfActions}>
                <Touchable onPress={() => setPreflightFailures([])} style={styles.pfDismiss}>
                  <Text style={styles.pfDismissTx}>Dismiss</Text>
                </Touchable>
                <Touchable
                  onPress={() => {
                    setPreflightFailures([]);
                    if (pendingModeRef.current) startTest(pendingModeRef.current);
                  }}
                  style={styles.pfRetry}
                >
                  <Text style={styles.pfRetryTx}>Retry check</Text>
                </Touchable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // ════════ TEST ════════
  if (screen === 'test') {
    const q = exam.questions[qi];
    const last = qi === exam.qCount - 1;
    // Offline → disable everything that hits the network: submit AND question navigation
    // (Save & next / Previous / palette jump all persist the answer via the API). Typing in the
    // current answer stays enabled (local — see the issue-2 decision); the banner explains why.
    // This also stops the offline-submit taps that unpinned the exam (canSubmitNow is the
    // safety net; disabling the buttons is the visible, first-line block).
    const offline = !proctor.online;
    return (
      // Exam-guard: engages screenshot-block + kiosk for the duration of the test; its
      // APP_BACKGROUNDED violation drives the tab-switch report (proctor.reportTabSwitch).
      <ExamSessionGuard
        examId={String(questionnaireId)}
        candidateId={String(questionnaireId)}
        config={{
          onViolation: handleViolation,
          onLockdownLost: handleLockdownLost,
          onLockdownRestored: handleLockdownRestored,
          onCallStateChange: handleCallStateChange,
          isExamEnding,
          // Kiosk (app-pin / screen-pin) engages ONLY when the test LOCKS the app to itself
          // (proctoring_config.lock_tab). A merely MONITORED test (Standard mode) logs tab
          // switches but must NOT pin: coupling the pin to `monitored` made Standard re-trigger
          // Android's "App is pinned" consent dialog on every 500ms kiosk re-check (it never
          // stopped). Open book forces lock_tab off (see exam.ts). Screenshot-block is a
          // separate guard and still applies regardless.
          disableKiosk: !exam.lockTab,
          // Open-book / unmonitored → start NONE of the detection monitors (AI-app, network,
          // accessibility, voice, call/DND, Bluetooth/system, process, integrity, clipboard). A
          // non-proctored test must neither flag violations nor request those permissions
          // (fixes the iOS Bluetooth prompt + mid-exam DND/phone-state demands for open book).
          disableMonitoring: !exam.monitored,
        }}
      >
        <GuidedAccessExamMarker />
        <View style={styles.root}>
          {mode === 'perq' && q ? (
            <>
              {examTop(`Question ${qi + 1} of ${exam.qCount} · per-question`, true)}
              {networkBanner}
              <KeyboardAwareScrollView
                contentContainerStyle={styles.pad}
                bottomOffset={24}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.qmeta}>
                  <View style={styles.num}>
                    <Text style={styles.numText}>{qi + 1}</Text>
                  </View>
                  <Text style={styles.label}>{q.topic.toUpperCase()}</Text>
                  {/* ⓘ toggles this part's instructions (only when the API sent some). */}
                  {q.partInstructions ? (
                    <Touchable
                      accessibilityLabel={
                        partInsOpen ? 'Hide part instructions' : 'Show part instructions'
                      }
                      onPress={() => setPartInsOpen((v) => !v)}
                      style={styles.partInsBtn}
                    >
                      <Icon.info size={14} color={partInsOpen ? PRIMARY.solid : T.mutedSoft} />
                    </Touchable>
                  ) : null}
                  <Text style={styles.marks}>{q.marks} marks</Text>
                </View>
                {/* This question's PART instructions (issue 32) — behind the ⓘ toggle above, like
                    web. Available on every question of the part (palette jumps). '' → nothing. */}
                {q.partInstructions && partInsOpen ? (
                  <View style={styles.partIns}>
                    <Icon.info size={13} color={T.mutedSoft} />
                    <Text style={styles.partInsText}>{q.partInstructions}</Text>
                  </View>
                ) : null}
                {/* Cap the question height so a very long prompt scrolls WITHIN this box
                  instead of pushing the answer input far down the page. Short questions
                  render fully (content below the cap → no inner scroll). */}
                <ScrollView
                  style={styles.questionScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
                  keyboardShouldPersistTaps="handled"
                >
                  <QuestionBody html={q.q} textStyle={styles.qText} onImagePress={setImageViewer} />
                </ScrollView>
                <Text style={[styles.label, { marginBottom: 8 }]}>YOUR ANSWER</Text>
                <TextInput
                  value={answers[qi]}
                  onChangeText={onAnswerChange}
                  multiline
                  placeholder="Type your answer here…"
                  placeholderTextColor={T.mutedSoft}
                  // Proctoring: hide the selection/copy/paste context menu for EVERY mode except
                  // open book, so the student can't copy or paste via the long-press menu.
                  // onAnswerChange adds the paste guard for the keyboard-clipboard / hardware path.
                  contextMenuHidden={!exam.openBook}
                  style={styles.textarea}
                />
                <Text style={[styles.label, { marginTop: 15, marginBottom: 8 }]}>
                  ATTACH HANDWRITTEN SCAN
                </Text>
                {/* Already-uploaded files from a resumed attempt — view-only (on the server
                  already, so no delete); new files add on top and stay removable. */}
                {(savedUrls[qi] ?? []).map((url, si) => (
                  <View key={`saved-${url}-${si}`} style={styles.fileChip}>
                    <Touchable
                      accessibilityLabel="View uploaded file"
                      onPress={() => openSavedFile(url)}
                      style={styles.fileChipMain}
                    >
                      <Icon.file size={16} color={ST.successInk} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.fileName} numberOfLines={1}>
                          {savedFileLabel(url, si)}
                        </Text>
                        <Text style={styles.fileMeta}>Uploaded · tap to view</Text>
                      </View>
                    </Touchable>
                    {/* Removable on resume: dropping it here shrinks the set the next save sends,
                      so the backend (replace semantics) drops it. Fixes the reported bug where a
                      resumed upload could be neither removed nor replaced. */}
                    <Touchable
                      accessibilityLabel="Remove uploaded file"
                      onPress={() =>
                        setSavedUrls((s) =>
                          s.map((arr, i) => (i === qi ? arr.filter((_, k) => k !== si) : arr)),
                        )
                      }
                    >
                      <Icon.x size={14} color={ST.successInk} />
                    </Touchable>
                  </View>
                ))}
                {(attachments[qi] ?? []).map((file, fi) => (
                  <View key={`${file.uri}-${fi}`} style={styles.fileChip}>
                    <Touchable
                      accessibilityLabel={`View ${file.name}`}
                      onPress={() => openAttachment(file)}
                      style={styles.fileChipMain}
                    >
                      <Icon.file size={16} color={ST.successInk} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.fileName} numberOfLines={1}>
                          {file.name}
                        </Text>
                        <Text style={styles.fileMeta}>{file.size} · tap to view</Text>
                      </View>
                    </Touchable>
                    <Touchable
                      accessibilityLabel="Remove file"
                      onPress={() =>
                        setAttachments((f) =>
                          f.map((arr, i) => (i === qi ? arr.filter((_, k) => k !== fi) : arr)),
                        )
                      }
                    >
                      <Icon.x size={14} color={ST.successInk} />
                    </Touchable>
                  </View>
                ))}
                {(savedUrls[qi]?.length ?? 0) + (attachments[qi]?.length ?? 0) < PERQ_MAX_FILES ? (
                  <Touchable
                    accessibilityLabel="Attach a scan"
                    onPress={() => openAttach('perq')}
                    style={styles.dropzone}
                  >
                    <Icon.camera size={22} color={T.mutedSoft} />
                    <Text style={styles.dzText}>Take a photo or browse files</Text>
                    <Text style={styles.dzSub}>
                      {PERQ_FORMATS.join(', ')} · max {PERQ_MAX_SIZE_MB} MB · up to {PERQ_MAX_FILES}{' '}
                      files
                    </Text>
                  </Touchable>
                ) : (
                  <Text style={styles.maxNote}>Maximum {PERQ_MAX_FILES} files reached</Text>
                )}
              </KeyboardAwareScrollView>
              <View style={[styles.examFoot, { paddingBottom: insets.bottom + 11 }]}>
                <Touchable
                  accessibilityLabel="Submit"
                  disabled={offline}
                  onPress={() => setSubmitOpen(true)}
                  style={[styles.footGhostSm, offline ? { opacity: 0.4 } : null]}
                >
                  <Text style={styles.footGhostText}>Submit</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Previous"
                  disabled={qi === 0 || offline}
                  onPress={goPrevQuestion}
                  style={[styles.footArrow, { opacity: qi === 0 || offline ? 0.4 : 1 }]}
                >
                  <Icon.chevL size={16} color={T.ink} />
                </Touchable>
                {last ? (
                  <Touchable
                    accessibilityLabel="Review and submit"
                    disabled={offline}
                    onPress={() => setSubmitOpen(true)}
                    style={[styles.footPrimary, offline ? { opacity: 0.4 } : null]}
                  >
                    <Text style={styles.footPrimaryText}>Review &amp; submit</Text>
                    <Icon.check size={14} color="#fff" />
                  </Touchable>
                ) : (
                  <Touchable
                    accessibilityLabel="Save and next"
                    disabled={saving || offline}
                    onPress={saveAndNext}
                    style={[
                      styles.footPrimary,
                      saving ? { opacity: 0.9 } : offline ? { opacity: 0.4 } : null,
                    ]}
                  >
                    <Text style={styles.footPrimaryText}>{saving ? 'Saving…' : 'Save & next'}</Text>
                    {saving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Icon.chevR size={15} color="#fff" />
                    )}
                  </Touchable>
                )}
              </View>
            </>
          ) : (
            <>
              {examTop('Single-file submission', false)}
              {networkBanner}
              <ScrollView contentContainerStyle={styles.pad}>
                <Text style={[styles.label, { marginBottom: 11 }]}>
                  ALL QUESTIONS · {exam.totalMarks} MARKS
                </Text>
                {/* PARTS SEGREGATION (issue 8): questions grouped under their part, each part
                    headed by its name + its instructions (sections[].instructions). Headers only
                    when there's more than one part or a part has instructions. */}
                <View style={{ gap: 16 }}>
                  {(() => {
                    const groups = groupByPart(exam.questions);
                    const showHeads = groups.length > 1 || groups.some((g) => g.instructions);
                    return groups.map((g) => (
                      <View key={`${g.name}-${g.indices[0] ?? 0}`} style={{ gap: 10 }}>
                        {showHeads ? (
                          <View style={styles.partHead}>
                            <Text style={styles.partHeadName}>{g.name.toUpperCase()}</Text>
                            {g.instructions ? (
                              <Text style={styles.partHeadIns}>{g.instructions}</Text>
                            ) : null}
                          </View>
                        ) : null}
                        {g.indices.map((i) => {
                          const qq = exam.questions[i];
                          if (!qq) return null;
                          return (
                            <View key={i} style={[styles.card, { padding: 13 }]}>
                              <View style={styles.qmetaSm}>
                                <View style={styles.numSm}>
                                  <Text style={styles.numSmText}>{i + 1}</Text>
                                </View>
                                <Text style={styles.label}>{qq.topic.toUpperCase()}</Text>
                                <Text style={styles.marks}>{qq.marks} marks</Text>
                              </View>
                              <QuestionBody
                                html={qq.q}
                                textStyle={styles.qCardText}
                                imageHeight={140}
                                onImagePress={setImageViewer}
                              />
                            </View>
                          );
                        })}
                      </View>
                    ));
                  })()}
                </View>
                <View style={styles.uploadBox}>
                  <Text style={styles.uploadTitle}>Upload your answer file</Text>
                  <Text style={styles.uploadDesc}>
                    Combine all answers into one document (handwritten scans are fine).{' '}
                    {exam.upload.maxFiles === 1 ? '1 file' : `Up to ${exam.upload.maxFiles} files`}{' '}
                    · {exam.upload.formats.join(', ')} · max {exam.upload.maxSizeMB} MB.
                  </Text>
                  {/* Already-uploaded sheet from a previous session (resume) — tap to view; ✕ to
                      replace it with a new file (a new upload overwrites it server-side). */}
                  {savedSheet ? (
                    <View style={styles.fileChip}>
                      <Touchable
                        accessibilityLabel="View uploaded answer sheet"
                        onPress={() =>
                          setViewTarget({ uri: savedSheet.url, name: savedSheet.name })
                        }
                        style={styles.fileChipMain}
                      >
                        <Icon.file size={16} color={ST.successInk} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.fileName} numberOfLines={1}>
                            {savedSheet.name}
                          </Text>
                          <Text style={styles.fileMeta}>Uploaded · tap to view</Text>
                        </View>
                      </Touchable>
                      <Touchable
                        accessibilityLabel="Replace uploaded answer sheet"
                        onPress={() => setSavedSheet(null)}
                      >
                        <Icon.x size={14} color={ST.successInk} />
                      </Touchable>
                    </View>
                  ) : null}
                  {bulkAttachments.map((file, i) => (
                    <View key={`${file.uri}-${i}`} style={styles.fileChip}>
                      <Touchable
                        accessibilityLabel={`View ${file.name}`}
                        onPress={() => openAttachment(file)}
                        style={styles.fileChipMain}
                      >
                        <Icon.file size={16} color={ST.successInk} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.fileName} numberOfLines={1}>
                            {file.name}
                          </Text>
                          <Text style={styles.fileMeta}>{file.size} · tap to view</Text>
                        </View>
                      </Touchable>
                      <Touchable
                        accessibilityLabel="Remove file"
                        onPress={() => setBulkAttachments((b) => b.filter((_, k) => k !== i))}
                      >
                        <Icon.x size={14} color={ST.successInk} />
                      </Touchable>
                    </View>
                  ))}
                  {bulkFileCount < exam.upload.maxFiles ? (
                    <Touchable
                      accessibilityLabel="Add a file"
                      onPress={() => openAttach('bulk')}
                      style={styles.dropzone}
                    >
                      {kindAllowsImages('bulk') ? (
                        <Icon.camera size={22} color={T.mutedSoft} />
                      ) : (
                        <Icon.upload size={22} color={T.mutedSoft} />
                      )}
                      <Text style={styles.dzText}>
                        {kindAllowsImages('bulk') ? 'Take a photo or browse files' : 'Browse files'}
                      </Text>
                      <Text style={styles.dzSub}>
                        {exam.upload.formats.join(', ')} · max {exam.upload.maxSizeMB} MB
                      </Text>
                    </Touchable>
                  ) : (
                    <Text style={styles.maxNote}>
                      {exam.upload.maxFiles === 1
                        ? 'One file added'
                        : `Maximum ${exam.upload.maxFiles} files reached`}
                    </Text>
                  )}
                </View>
              </ScrollView>
              <View style={[styles.examFoot, { paddingBottom: insets.bottom + 11 }]}>
                <Touchable
                  accessibilityLabel="Submit assignment"
                  disabled={offline}
                  onPress={() =>
                    bulkFileCount === 0
                      ? showAlert('Please upload your answer file before submitting.')
                      : setSubmitOpen(true)
                  }
                  style={[
                    styles.footPrimary,
                    { flex: 1, opacity: offline || bulkFileCount === 0 ? 0.5 : 1 },
                  ]}
                >
                  <Icon.check size={15} color="#fff" />
                  <Text style={styles.footPrimaryText}>Submit assignment</Text>
                </Touchable>
              </View>
            </>
          )}

          {/* Palette sheet */}
          {paletteOpen ? (
            <View style={styles.overlay}>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setPaletteOpen(false)}
                style={StyleSheet.absoluteFill}
              >
                <View />
              </Touchable>
              <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
                <View style={styles.grab} />
                <Text style={styles.sheetTitle}>Question palette</Text>
                <Text style={styles.sheetSub}>
                  {offline
                    ? 'You’re offline — reconnect to switch questions.'
                    : 'Tap any question to jump to it.'}
                </Text>
                {/* PARTS SEGREGATION (issue 8): cells grouped under their part's name when the
                    test has more than one part. Numbering stays global (Q1…Qn). */}
                <View style={[{ gap: 12 }, offline ? { opacity: 0.4 } : null]}>
                  {(() => {
                    const groups = groupByPart(exam.questions);
                    const showHeads = groups.length > 1;
                    const cell = (i: number): JSX.Element => {
                      const done = saved[i] ?? false;
                      const cur = i === qi;
                      return (
                        <Touchable
                          key={i}
                          accessibilityLabel={`Question ${i + 1}`}
                          disabled={offline}
                          onPress={() => {
                            goToQuestion(i);
                            setPaletteOpen(false);
                          }}
                          style={[
                            styles.palCell,
                            cur
                              ? {
                                  borderColor: PRIMARY.solid,
                                  borderWidth: 2,
                                  backgroundColor: PRIMARY.soft,
                                }
                              : done
                                ? { backgroundColor: PRIMARY.solid, borderColor: PRIMARY.solid }
                                : null,
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: FONTS.monoBold,
                              fontSize: 13,
                              color: cur ? PRIMARY.ink : done ? '#fff' : T.muted,
                            }}
                          >
                            {i + 1}
                          </Text>
                        </Touchable>
                      );
                    };
                    return groups.map((g) => (
                      <View key={`${g.name}-${g.indices[0] ?? 0}`} style={{ gap: 7 }}>
                        {showHeads ? (
                          <Text style={styles.partHeadName}>{g.name.toUpperCase()}</Text>
                        ) : null}
                        <View style={styles.palGrid}>{g.indices.map(cell)}</View>
                      </View>
                    ));
                  })()}
                </View>
                {/* Status legend — matches the palette cell states. */}
                <View style={styles.palLegend}>
                  <View style={styles.legItem}>
                    <View style={[styles.legDot, { backgroundColor: PRIMARY.solid }]} />
                    <Text style={styles.legText}>Answered</Text>
                  </View>
                  <View style={styles.legItem}>
                    <View
                      style={[
                        styles.legDot,
                        {
                          borderWidth: 2,
                          borderColor: PRIMARY.solid,
                          backgroundColor: PRIMARY.soft,
                        },
                      ]}
                    />
                    <Text style={styles.legText}>Current</Text>
                  </View>
                  <View style={styles.legItem}>
                    <View style={[styles.legDot, { borderWidth: 1, borderColor: T.line }]} />
                    <Text style={styles.legText}>Not answered</Text>
                  </View>
                </View>
                <Touchable
                  accessibilityLabel="Submit test"
                  disabled={offline}
                  onPress={() => {
                    setPaletteOpen(false);
                    setSubmitOpen(true);
                  }}
                  style={[
                    styles.sheetPrimary,
                    { marginTop: 15 },
                    offline ? { opacity: 0.4 } : null,
                  ]}
                >
                  <Icon.check size={14} color="#fff" />
                  <Text style={styles.sheetPrimaryText}>Submit test</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Close"
                  onPress={() => setPaletteOpen(false)}
                  style={[styles.sheetGhost, { marginTop: 10 }]}
                >
                  <Text style={styles.sheetGhostText}>Close</Text>
                </Touchable>
              </View>
            </View>
          ) : null}

          {/* Submit sheet */}
          {submitOpen ? (
            <View style={styles.overlay}>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setSubmitOpen(false)}
                style={StyleSheet.absoluteFill}
              >
                <View />
              </Touchable>
              <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
                <View style={styles.grab} />
                <Text style={styles.sheetTitle}>Submit your answers?</Text>
                <Text style={styles.sheetSub}>
                  Once submitted you can&apos;t upload or edit further.
                </Text>
                <View style={styles.summaryCard}>
                  {mode === 'bulk' ? (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryL}>Files attached</Text>
                      <Text style={styles.summaryV}>
                        {bulkFileCount} of {exam.upload.maxFiles}
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryL}>Questions answered</Text>
                        <Text style={styles.summaryV}>
                          {ansCount} of {exam.qCount}
                        </Text>
                      </View>
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryL}>Files attached</Text>
                        <Text style={styles.summaryV}>{fileCount} files</Text>
                      </View>
                    </>
                  )}
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryL}>Time remaining</Text>
                    <Text style={styles.summaryV}>{fmt(secs)}</Text>
                  </View>
                </View>
                <View style={styles.row9}>
                  <Touchable
                    accessibilityLabel="Keep working"
                    onPress={() => setSubmitOpen(false)}
                    style={[styles.sheetGhost, { flex: 1 }]}
                  >
                    <Text style={styles.sheetGhostText}>Keep working</Text>
                  </Touchable>
                  <Touchable
                    accessibilityLabel="Submit now"
                    disabled={offline}
                    onPress={() => {
                      setSubmitOpen(false);
                      // Bulk: upload the added files, then finalize. Per-Q: record time
                      // + save the current answer (if any), then finalize.
                      if (mode === 'bulk') void submitBulk();
                      else void finalizePerQ(SubmissionType.manual);
                    }}
                    style={[styles.sheetPrimary, { flex: 1 }, offline ? { opacity: 0.4 } : null]}
                  >
                    <Text style={styles.sheetPrimaryText}>
                      {offline ? 'No connection' : 'Submit now'}
                    </Text>
                  </Touchable>
                </View>
              </View>
            </View>
          ) : null}

          {/* Attach chooser — cross-platform bottom sheet (replaces a native Alert that
            dropped buttons on Android). Shown for both per-question and bulk attach. */}
          {attachKind ? (
            <View style={styles.overlay}>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setAttachKind(null)}
                style={StyleSheet.absoluteFill}
              >
                <View />
              </Touchable>
              <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
                <View style={styles.grab} />
                <Text style={styles.sheetTitle}>Add answer scan</Text>
                <Text style={styles.sheetSub}>Choose how to attach your answer.</Text>
                {attachSources(attachKind).map((opt) => (
                  <Touchable
                    key={opt.src}
                    accessibilityLabel={opt.label}
                    onPress={() => {
                      logger.info(`[subjective] tapped "${opt.label}" → ${opt.src}`);
                      chooseSource(opt.src);
                    }}
                    style={styles.attachOption}
                  >
                    <View style={styles.attachOptionIcon}>
                      <opt.Icon size={19} color={PRIMARY.solid} />
                    </View>
                    <Text style={styles.attachOptionText}>{opt.label}</Text>
                    <Icon.chevR size={16} color={T.mutedSoft} />
                  </Touchable>
                ))}
              </View>
            </View>
          ) : null}

          {blurOverlay}
          {splitScreenOverlay}
          {lockdownOverlay}
          {callOverlay}
          {permOverlay}
          {reconnectOverlay}
          <FileViewer
            uri={viewTarget?.uri ?? null}
            name={viewTarget?.name}
            onClose={() => setViewTarget(null)}
          />
          {/* Question-image preview (SUB issue 28). It's zIndex 100 — above the blocking overlays
              (zIndex 50) — so hide it while any blocker is up, or an open preview would cover the
              tab-switch / call / lockdown / permission / reconnect overlay. */}
          {imageViewer &&
          !blurOverlay &&
          !splitScreenOverlay &&
          !lockdownOverlay &&
          !callOverlay &&
          !permOverlay &&
          !reconnectOverlay ? (
            <ImageViewer uri={imageViewer} onClose={() => setImageViewer(null)} />
          ) : null}
        </View>
      </ExamSessionGuard>
    );
  }

  // ════════ RECEIPT ════════
  if (screen === 'receipt') {
    const summary =
      mode === 'bulk'
        ? `${bulkFileCount} file${bulkFileCount !== 1 ? 's' : ''} uploaded · combined submission`
        : // Count what actually reached the server (saved answers), so it matches the
          // faculty side — not local typed text. Fixes "0 of 3" when Q1 was auto-saved
          // on timer expiry.
          `${completedCount} of ${exam.qCount} submitted${
            fileCount > 0 ? ` · ${fileCount} file${fileCount !== 1 ? 's' : ''} attached` : ''
          }`;
    // Faculty ended the test / removed the student over realtime → don't present it as a normal
    // "Answers submitted" success: the work IS saved, but the reason differs (handoff §5).
    const endedTitle =
      endedVariant === 'removed'
        ? 'Faculty removed you from this test'
        : endedVariant === 'ended'
          ? 'Faculty ended this test'
          : null;
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Touchable accessibilityLabel="Back" onPress={backHome} style={styles.headBack}>
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle}>
              {endedTitle ? 'Test ended' : 'Submission received'}
            </Text>
            <Text style={styles.headSub}>{exam.title}</Text>
          </View>
        </View>
        {/* Static top — the submission summary stays put while the log scrolls under it. */}
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <View
            style={[styles.card, styles.row, { borderColor: '#1A946266', padding: 17, gap: 14 }]}
          >
            <View style={styles.successIcon}>
              <Icon.check size={25} color={ST.success} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.receiptTitle}>
                {endedTitle ? 'Your work was saved' : 'Answers submitted'}
              </Text>
              <Text style={styles.receiptSub}>{summary}</Text>
            </View>
          </View>
          {/* Faculty ended / removed via realtime — the reason the test was submitted for you. */}
          {endedVariant ? (
            <View style={{ marginTop: 12 }}>
              {/* Distinct heading per reason (matches web); the shared body copy stays. */}
              <FacultyEndedNotice variant={endedVariant} title={endedTitle ?? undefined} />
            </View>
          ) : null}
        </View>
        {/* Proctoring log — server-sourced (getStudentSubjectiveTestResults.proctor_actions), the
            SAME record the results screen shows, so it's retained across a resume. Hidden entirely
            when the server reports no events (open book / a clean attempt) — no empty card. */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 15,
            paddingBottom: 12,
            gap: 15,
          }}
        >
          {receiptProctorLog.length > 0 ? (
            <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
              <View style={styles.logHead}>
                <Icon.shield size={15} color={T.muted} />
                <Text style={styles.label}>PROCTORING LOG</Text>
                <Text style={styles.logCount}>
                  {receiptProctorLog.length} event{receiptProctorLog.length !== 1 ? 's' : ''}
                </Text>
              </View>
              {receiptProctorLog.map((e, i) => (
                <View key={i} style={styles.integRow}>
                  <View style={[styles.sevDot, { backgroundColor: T.mutedSoft }]} />
                  <Text style={styles.integMsg} numberOfLines={1}>
                    {e.label}
                  </Text>
                  <Text style={styles.integAt}>{e.at}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        {/* Sticky footer — the "results released by faculty" note + "Back to dashboard" stay
            pinned to the bottom no matter how long the log is. Results aren't viewable here. */}
        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: insets.bottom + 13,
            gap: 12,
            borderTopWidth: 1,
            borderTopColor: T.line,
            backgroundColor: T.bg,
          }}
        >
          <Text style={styles.centerNote}>
            Results will be released by your faculty. You&apos;ll get a notification when grades are
            published.
          </Text>
          <Touchable
            accessibilityLabel="Back to dashboard"
            onPress={backHome}
            style={styles.lgPrimary}
          >
            <Text style={styles.lgPrimaryText}>Back to dashboard</Text>
          </Touchable>
        </View>
      </View>
    );
  }

  // ════════ RESULTS — real data via getStudentSubjectiveTestResults ════════
  if (screen === 'results') {
    return <SubjectiveResultsScreen testId={questionnaireId} onExit={() => setScreen('receipt')} />;
  }

  return <View style={styles.root} />;
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  // Terminal-message screen (getSubjectiveTest in-body 204, e.g. tab-switch limit exceeded).
  notice: { alignItems: 'center', justifyContent: 'center', padding: 28 },
  noticeIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  noticeText: { fontSize: 14.5, color: T.ink, textAlign: 'center', lineHeight: 22 },
  // Exam-guard pre-flight failure sheet.
  pfOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  pfSheet: { backgroundColor: T.surface, borderRadius: 18, padding: 18, maxHeight: '80%' },
  pfTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, marginBottom: 4 },
  pfSub: { fontSize: 13, color: T.muted, lineHeight: 19, marginBottom: 12 },
  pfList: { flexGrow: 0 },
  pfItem: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  pfGuided: { marginTop: 4 },
  pfDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ST.danger, marginTop: 6 },
  pfMsg: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  pfInstruction: { fontSize: 12.5, color: T.muted, lineHeight: 18, marginTop: 2 },
  pfGrantBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: ST.danger,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  pfGrantTx: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  pfActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  pfDismiss: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
  },
  pfDismissTx: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
  pfRetry: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    backgroundColor: PRIMARY.solid,
  },
  pfRetryTx: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center' },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  row9: { flexDirection: 'row', gap: 9 },
  pad: { padding: 16 },
  // instructions gradient head
  gradHead: { overflow: 'hidden', paddingHorizontal: 18, paddingBottom: 22 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  gradBack: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontFamily: FONTS.sansBold, fontSize: 15, color: '#fff' },
  eyebrowSub: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  gradEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 1,
    marginTop: 15,
  },
  gradTitle: { fontFamily: FONTS.serif, fontSize: 25, color: '#fff', marginTop: 4, lineHeight: 28 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  stat: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 13,
  },
  statL: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.5 },
  statV: { fontFamily: FONTS.monoBold, fontSize: 19, color: T.ink, marginTop: 7 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
  cardEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  cardNote: { fontSize: 12, color: T.muted, marginTop: 9 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pillOrange: {
    backgroundColor: PRIMARY.soft,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pillOrangeText: { fontFamily: FONTS.sansSemibold, fontSize: 11, color: PRIMARY.ink },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  secRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  num: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontFamily: FONTS.monoBold, fontSize: 12.5, color: PRIMARY.ink },
  numSm: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numSmText: { fontFamily: FONTS.monoBold, fontSize: 11, color: PRIMARY.ink },
  // Name + part instructions stacked; the column (not the Text) takes the row's free width.
  secBody: { flex: 1, minWidth: 0, gap: 3 },
  secT: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  secIns: { fontSize: 12, color: T.muted, lineHeight: 18 },
  secR: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  insHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 20,
    marginBottom: 11,
    marginHorizontal: 2,
  },
  insH2: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  insEb: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  insCard: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'flex-start',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 12,
    marginBottom: 9,
  },
  insTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  warnBanner: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: '#C2810C1A',
    borderWidth: 1,
    borderColor: '#C2810C52',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
  },
  warnTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  agree: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 6,
    marginTop: 13,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  agreeTx: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 19 },
  stickyCta: {
    paddingHorizontal: 16,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 13,
    // Solid brand purple so the enabled state reads as clearly active (the lighter
    // lavender looked disabled even when enabled). Disabled state dims via opacity.
    backgroundColor: PRIMARY.solid,
  },
  startText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
  // generic head
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink, lineHeight: 25 },
  headSub: { fontSize: 11, color: T.muted, marginTop: 2 },
  // mode
  modeCard: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 16,
    padding: 17,
  },
  modeIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modeTitle: { fontFamily: FONTS.sansBold, fontSize: 15.5, color: T.ink },
  modeDesc: { fontSize: 12.5, color: T.muted, marginTop: 6, lineHeight: 19 },
  chooseText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, marginTop: 12 },
  // exam top
  examTop: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  etRow1: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9 },
  etTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  etSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 14 },
  etRow2: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  etQn: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  barTrack: {
    flex: 1,
    height: 5,
    backgroundColor: T.surfaceAlt,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: PRIMARY.solid },
  paletteBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  netBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  netText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 12 },
  // perq
  qmeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  // Part-instructions note under the question header (test screen).
  partIns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  partInsText: { flex: 1, fontSize: 12, color: T.muted, lineHeight: 17 },
  // ⓘ hit target next to the PART label (small icon → pad it to a comfortable tap size).
  partInsBtn: { padding: 6, margin: -6 },
  // Part header in the one_go question list + the palette (parts segregation).
  partHead: { gap: 3, paddingHorizontal: 2 },
  partHeadName: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: PRIMARY.ink,
    letterSpacing: 0.5,
  },
  partHeadIns: { fontSize: 12, color: T.muted, lineHeight: 18 },
  qmetaSm: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  label: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.4 },
  marks: { marginLeft: 'auto', fontFamily: FONTS.monoBold, fontSize: 11.5, color: PRIMARY.ink },
  qText: { fontSize: 14.5, color: T.ink, lineHeight: 22, marginBottom: 16 },
  // Bounds a long question so it scrolls internally; short questions size to content.
  questionScroll: { maxHeight: 280, marginBottom: 4 },
  qCardText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  textarea: {
    minHeight: 120,
    // Cap growth so a long answer scrolls WITHIN the box instead of stretching the
    // page and pushing the footer/navigation off-screen.
    maxHeight: 260,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.surface,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: ST.successSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  fileChipMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  fileName: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: ST.successInk },
  fileMeta: { fontSize: 11, color: ST.success },
  dropzone: {
    borderWidth: 1.5,
    borderColor: T.line,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  dzText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.muted },
  dzSub: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  examFoot: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footGhostSm: {
    height: 34,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
  },
  footGhostText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },
  footArrow: {
    width: 46,
    height: 46,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
  },
  footPrimary: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  footPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  // bulk
  uploadBox: {
    marginTop: 16,
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: '#7E4A8E47',
    borderRadius: 16,
    padding: 16,
  },
  uploadTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, marginBottom: 4 },
  uploadDesc: { fontSize: 12, color: T.muted, marginBottom: 12, lineHeight: 18 },
  maxNote: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    paddingVertical: 6,
  },
  // sheets
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 30,
    backgroundColor: 'rgba(18,16,14,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  grab: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  sheetSub: { fontSize: 12.5, color: T.muted, marginTop: 5, marginBottom: 13 },
  attachOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  attachOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachOptionText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: T.ink },
  palGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  palCell: {
    width: '14.5%',
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  palLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legDot: { width: 12, height: 12, borderRadius: 4, backgroundColor: T.surface },
  legText: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted },
  sheetPrimary: {
    flexDirection: 'row',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  sheetPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  sheetGhost: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  sheetGhostText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  summaryCard: { backgroundColor: T.surfaceAlt, borderRadius: 12, padding: 12, marginVertical: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  summaryL: { fontSize: 13, color: T.muted },
  summaryV: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  // blur
  blur: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    backgroundColor: 'rgba(20,18,16,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  blurCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: T.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
  },
  blurIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  blurTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, marginBottom: 6 },
  blurBody: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  blurGuide: { alignSelf: 'stretch' },
  blurBtn: {
    height: 46,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  blurBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: '#fff' },
  // receipt
  successIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  receiptSub: { fontSize: 12.5, color: T.muted, marginTop: 3 },
  logHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  logCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  logEmpty: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 18 },
  integRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  sevDot: { width: 7, height: 7, borderRadius: 4 },
  integMsg: { flex: 1, fontSize: 12, color: T.muted },
  integAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  centerNote: {
    fontSize: 12,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 8,
  },
  lgPrimary: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY.solid,
    borderRadius: 13,
  },
  lgPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
  // results
  hero: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: PRIMARY.solid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroScore: { fontFamily: FONTS.monoBold, fontSize: 26, color: '#fff' },
  heroScoreSmall: { fontFamily: FONTS.sansMedium, fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  heroCourse: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3 },
  gradePill: {
    alignSelf: 'flex-start',
    marginTop: 7,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  gradePillText: { fontFamily: FONTS.sansSemibold, fontSize: 11, color: '#fff' },
  feedbackText: { fontSize: 13, color: T.muted, lineHeight: 20 },
  byqHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  byqTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  byqHint: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  qGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qCell: {
    width: '18%',
    flexGrow: 1,
    height: 50,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  qCellN: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  qCellS: { fontFamily: FONTS.monoBold, fontSize: 9 },
  // detail
  scoreBand: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 12 },
  scoreBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBoxText: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  scoreTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  scoreBand2: { fontSize: 12, color: T.muted, marginTop: 1 },
  ansToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 13 },
  fileTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 6,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  fileTagText: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  ansOpen: { paddingHorizontal: 15, paddingBottom: 13 },
  ansText: {
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingTop: 11,
  },
  ansClamp: {
    paddingHorizontal: 15,
    paddingBottom: 13,
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
  },
  panel: { borderRadius: 11, padding: 12 },
  panelLabel: { fontFamily: FONTS.monoBold, fontSize: 10.5, letterSpacing: 0.4 },
  li: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  liText: { flex: 1, fontSize: 13, lineHeight: 20 },
  facComment: { fontSize: 13, color: T.ink, lineHeight: 20, marginTop: 6 },
  detailBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  detailBtnPrimary: { backgroundColor: PRIMARY.solid, borderColor: PRIMARY.solid },
  detailBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
