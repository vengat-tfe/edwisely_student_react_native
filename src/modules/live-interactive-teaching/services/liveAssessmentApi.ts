// Live Assessment / Survey backend — hybrid Firestore (real-time) + REST (lifecycle/results).
// Firestore carries question delivery, the current-question pointer, and answer capture; REST
// carries validate/seen/end (Lambda) + canonical answer copy & final results (Flask). All
// Firestore access goes through the @core/firebase seam — never the SDK. See
// LIVE_ASSESSMENT_IMPLEMENTATION.md.
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { firebase } from '@core/firebase';
import { logger } from '@core/utils';

import type {
  LiveAnswerDoc,
  LiveMetaInfo,
  LiveQuestionDoc,
  LiveResultData,
  LiveStudentDoc,
  LiveStudentStatus,
  ValidateCodeResponse,
} from './liveTypes';

// Lambda base (join / seen / end). The stage segment is the SINGLE source in environments.ts
// (env.environment.appEnvironment → staging 'test' · production 'vapt') — same as every other
// module. Never hardcode the stage here: 'prod' is a legal LambdaEnv value but no environment
// uses it, and hardcoding it pointed production at a non-existent stage.
const lambdaBase = `https://ycngba0n0j.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}/liveAssessment`;
const lambda = apiFor(lambdaBase);

// ── Firestore paths (everything hangs off "{test_id}_{code}") ─────────────────
export const docId = (testId: number | string, code: string): string => `${testId}_${code}`;
const metaPath = (id: string): string => `live_assessments/${id}/metadata/info`;
const questionsPath = (id: string): string => `live_assessments/${id}/Questions`;
const questionPath = (id: string, qid: string | number): string =>
  `live_assessments/${id}/Questions/${qid}`;
const answerPath = (id: string, qid: string | number, uid: string | number): string =>
  `live_assessments/${id}/Questions/${qid}/students/${uid}`;
const studentsPath = (id: string): string => `live_assessments/${id}/students`;
const studentPath = (id: string, uid: string | number): string => `${studentsPath(id)}/${uid}`;

/** Firestore Timestamp | millis | ISO → millis (ques_published_time / answered_at). */
export const tsToMillis = (v: unknown): number | null => {
  if (v == null) return null;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; // seconds vs ms
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  const o = v as { toMillis?: () => number; seconds?: number };
  if (typeof o.toMillis === 'function') return o.toMillis();
  if (typeof o.seconds === 'number') return o.seconds * 1000;
  return null;
};

/** Seconds left for a question: timelimit − (now − ques_published_time), clamped to 0.
 *  Returns null when the question has no timelimit (untimed → treat as still running).
 *  `nowMs` lets the caller pass a SERVER-synced clock (Date.now() + offset) so two devices whose
 *  system clocks differ still compute the same remaining time and hit 0 at the same real instant
 *  (LIT #2 — the Android/iOS ~3s mismatch that let a device submit after the question really ended).
 *  Defaults to the device clock for callers that don't have an offset (e.g. the coarse lobby gate). */
// The get-ready lead-in publishes ques_published_time a few seconds AHEAD, so `remaining` legitimately
// exceeds timelimit by a SMALL amount (that excess is the "starts in Ns" countdown). This caps how far
// ahead we trust: a device clock changed to the PAST mid-assessment makes `passed` hugely negative and
// would otherwise show an absurd multi-hour/day timer (the reported bug). Beyond this lead we treat the
// question as just-starting with a full timelimit. No real faculty lead is anywhere near 2 minutes.
const MAX_GETREADY_LEAD_SEC = 120;
export const remainingSecFor = (
  q: LiveQuestionDoc | null | undefined,
  nowMs: number = Date.now(),
): number | null => {
  if (!q || q.timelimit == null) return null;
  const publishedMs = tsToMillis(q.ques_published_time);
  if (publishedMs == null) return q.timelimit; // not published yet → full time
  const passed = Math.floor((nowMs - publishedMs) / 1000);
  const remaining = q.timelimit - passed;
  if (remaining <= 0) return 0;
  // Clamp a wrong (past-set) clock's absurd lead back to the full timelimit; keep a real get-ready lead.
  if (remaining > q.timelimit + MAX_GETREADY_LEAD_SEC) return q.timelimit;
  return remaining;
};

/** Mid-assessment clock guard: is the device clock set well into the PAST relative to when the CURRENT
 *  question was published? With a correct clock `now` is at/after the publish time (minus the small
 *  get-ready lead the faculty publishes ahead), so `now` being far BEFORE the publish time can only mean
 *  the device date was moved back after joining. `nowMs` should be the offset-corrected device clock.
 *  (A future-set clock isn't flagged here — it's indistinguishable from a legitimately expired question;
 *  the join guard covers entry, and the runner still shows a bounded timer via remainingSecFor's cap.) */
export const clockLooksWrong = (q: LiveQuestionDoc | null | undefined, nowMs: number): boolean => {
  if (!q || q.timelimit == null) return false;
  const publishedMs = tsToMillis(q.ques_published_time);
  if (publishedMs == null) return false;
  return (nowMs - publishedMs) / 1000 < -MAX_GETREADY_LEAD_SEC;
};

/** True for any AUTO-advancing pace — 'auto-paced', 'auto-pilot', 'autopilot', 'auto pilot', … In
 *  these the questions advance on their OWN (no faculty tap), so the between-questions copy must say
 *  so, NOT "waiting for your faculty" (LI-MOB-009). Matched loosely on the substring "auto" so a
 *  hyphen/spelling variant of whatever the backend sends in `pacing_mode` still counts; 'faculty-paced'
 *  has no "auto", so it is never a false positive. */
export const isAutoPaced = (pacingMode: string | null | undefined): boolean =>
  !!pacingMode && pacingMode.toLowerCase().includes('auto');

/** Lobby gate: given the faculty metadata, the ordered bank, and whether THIS student has an
 *  answer doc for the current question, decide whether to drop into the live runner or keep
 *  waiting on the lobby (with a reason for the wait copy).
 *  - completed                                   → enter (results)
 *  - not started (current_question 0)            → wait 'start'
 *  - unanswered & time remaining                 → enter (answer it live)
 *  - answered (published OR not)                  → enter (locked-in answer, then reveal on publish)
 *  - unanswered & timed out (missed it)          → enter (question shown in its "Time's up" state) */
export type LiveEntryGate =
  | { enter: true }
  | { enter: false; reason: 'start' | 'answered' | 'timeout' };
export const decideEntry = (
  info: LiveMetaInfo | null,
  bank: LiveQuestionDoc[],
  answered: boolean,
): LiveEntryGate => {
  if (!info) return { enter: false, reason: 'start' };
  if (info.status === 'completed') return { enter: true };
  const n = info.current_question ?? 0;
  if (n <= 0) return { enter: false, reason: 'start' };
  const q = bank[n - 1];
  if (!q) return { enter: false, reason: 'start' }; // bank not ready / index out of range
  // A student who ALREADY answered the current question enters the runner — which shows their
  // locked-in answer and reveals the correct one when the faculty publishes / moves on. Previously
  // an answered-but-not-yet-published student was parked on the lobby ('answered' wait), so on a
  // rejoin they were stuck on the waiting screen and never saw the question or the follow-up reveal
  // (LIT-S-002). Web enters the runner here, so mobile now matches.
  if (answered) return { enter: true };
  // An UNanswered question enters the runner whether its timer is still running (answer it live) or
  // has already expired. On expiry the runner renders the question in its blocked "Time's up" state
  // — web parity: a student who joins AFTER a question's time is up still sees that question with the
  // "Time's up" status, instead of being parked on the lobby with a neutral "waiting" message
  // (LI-MOB-004). The faculty's next advance/reveal drives the runner on from there.
  return { enter: true };
};

// ── Dev-only Firestore trace ──────────────────────────────────────────────────
// Human-readable log of every live Firestore listener snapshot + read/write, so the incoming
// data is visible in Metro while testing. No-op in production (logger gates on __DEV__).
const readableTs = (v: unknown): string | null => {
  const ms = tsToMillis(v);
  return ms == null ? null : new Date(ms).toISOString();
};
const fsLog = (label: string, data: unknown): void => logger.debug(`🔥 FS ${label}`, data);

// ── Join clock guard (#25) ────────────────────────────────────────────────────
// The biggest gap the device clock may differ from the server clock before we refuse entry — generous
// enough that normal round-trip jitter never trips it, tight enough to catch a genuinely wrong clock.
const CLOCK_SKEW_TOLERANCE_MS = 60_000;

/** Device→server skew (ms) read from a REST response's `Date` header — NTP-midpoint style. Hits a
 *  real always-answering endpoint (a bogus code → 200 `{valid:false}`) with a GET so API Gateway
 *  returns a normal response whose `Date` header is the server clock. Works with a badly-wrong device
 *  clock (validateCode already succeeded with it) and, via AbortController, can never hang. Returns
 *  null on any failure/timeout OR if the `Date` header is unreadable (the caller then falls back). */
const httpSkewMs = async (timeoutMs = 6000): Promise<number | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(`${lambdaBase}/validateCode?code=__clockcheck__`, {
      method: 'GET',
      signal: controller.signal,
    });
    const t1 = Date.now();
    const dateHeader = res.headers.get('date');
    const serverMs = dateHeader ? Date.parse(dateHeader) : NaN;
    if (Number.isNaN(serverMs)) return null;
    return Math.round(serverMs - (t0 + t1) / 2); // server − device
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const liveApi = {
  // ── REST · Lambda (lifecycle) ──────────────────────────────────────────────
  /** Validate a join code + enroll (open/hybrid). Returns valid:false + message on failure. */
  validateCode: (code: string): Promise<ValidateCodeResponse> =>
    lambda.get<ValidateCodeResponse>(`/validateCode?code=${encodeURIComponent(code)}`),

  /** Mark the assessment seen (increments reentry_attempts). Fire-and-forget, once. */
  updateSeenStatus: (testId: number): void => {
    // Fire-and-forget: direct api calls don't trigger the global popup (only the Query cache
    // does), and .catch swallows failures — the doc says never surface these.
    void lambda.get(`/updateseenstatus?test_id=${testId}`).catch(() => undefined);
  },

  /** Student-initiated / final end. Blocks future re-entry (end_by_student=1). */
  endStudentTest: (testId: number): Promise<{ status?: boolean; message?: string }> =>
    lambda.post('/endStudentTest', { test_id: String(testId) }),

  // ── REST · Flask (canonical copy + results) ────────────────────────────────
  /** Durable RDS copy of a submitted answer. Form-encoded, fire-and-forget (UI never blocks). */
  submitLiveQuestion: (form: {
    testId: number;
    questionId: number;
    questionType: string;
    answer: string | number;
    timetaken: number;
  }): void => {
    const body = new URLSearchParams({
      test_id: String(form.testId),
      question_id: String(form.questionId),
      question_type: form.questionType || '2',
      answer: String(form.answer),
      timetaken: String(form.timetaken),
    }).toString();
    void api
      .post('/questionnaire/v2/submitLiveQuestion', body, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      })
      .catch(() => undefined);
  },

  /** Final per-student results (only meaningful once the test is completed server-side). */
  getResult: (testId: number): Promise<{ data?: LiveResultData }> =>
    api.get(`/live_assessment/getLiveAssessmentResult?test_id=${testId}`),

  // ── Firestore (real-time) ──────────────────────────────────────────────────
  /** One-time read of the ordered question bank (sorted by `order` ascending). */
  readQuestions: async (id: string): Promise<LiveQuestionDoc[]> => {
    const qs = await firebase.firestore.queryCollection<LiveQuestionDoc>(questionsPath(id));
    const sorted = [...qs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    fsLog(`Questions bank ← ${id}`, {
      count: sorted.length,
      questions: sorted.map((q) => ({ id: q.id, order: q.order, timelimit: q.timelimit })),
    });
    return sorted;
  },

  /** Seed the student's participation record on join. */
  writeJoin: (id: string, uid: number, student: LiveStudentDoc): Promise<void> =>
    firebase.firestore.setDoc<LiveStudentDoc>(studentPath(id, uid), {
      ...student,
      status: 'joined',
    }),

  /** One-time read of the student's participation record. */
  readStudent: (id: string, uid: number): Promise<LiveStudentDoc | null> =>
    firebase.firestore.getDoc<LiveStudentDoc>(studentPath(id, uid)),

  /** Measure this device's clock offset from the Firestore SERVER clock (LIT #2). Writes a
   *  server-stamped ping to the student's own doc (merge — no other field touched) and reads it back,
   *  estimating offset ≈ serverTime − (t0+t1)/2 (NTP round-trip midpoint, so one-way latency mostly
   *  cancels). The countdown then runs on `Date.now() + offset`, so an Android and an iOS device whose
   *  system clocks differ by a few seconds still agree with the server (and each other) on how much
   *  time is left — closing the window where a lagging device let a student submit after the question
   *  had really ended. Returns the offset in ms (0 on any failure → safe fall back to the device clock). */
  measureServerOffset: async (id: string, uid: number): Promise<number> => {
    const path = studentPath(id, uid);
    const t0 = Date.now();
    try {
      await firebase.firestore.setDoc<{ client_clock_ping: unknown }>(path, {
        client_clock_ping: firebase.firestore.serverTimestamp(),
      });
      const doc = await firebase.firestore.getDoc<{ client_clock_ping?: unknown }>(path);
      const serverMs = tsToMillis(doc?.client_clock_ping ?? null);
      if (serverMs == null) return 0;
      const t1 = Date.now();
      const offset = Math.round(serverMs - (t0 + t1) / 2);
      fsLog(`clock offset ← ${id}`, { serverMs, roundTripMs: t1 - t0, offset });
      return offset;
    } catch {
      return 0;
    }
  },

  /** JOIN clock guard: decide whether the device clock is close enough to the SERVER clock to enter.
   *  `skewMs = server − device` (negative = device running ahead), `null` = detected via a Firestore
   *  stall (amount unknown). Robust against a drastically-wrong clock (a past month/year), which makes
   *  Firestore auth STALL forever — the earlier "join spins, no alert" bug:
   *   1. Probe the server clock over PLAIN HTTP (the `Date` header of a real always-200 endpoint). HTTP
   *      has no clock dependency (validateCode already succeeded with the bad clock) and never hangs.
   *   2. If HTTP can't read the server time, fall back to the Firestore probe but RACE it against a
   *      timeout — a stall there is itself proof the clock is broken, so we BLOCK on timeout.
   *  A clean failure (network error, not a stall) → ok:true, so a transient blip never locks a student
   *  out. Tolerance = CLOCK_SKEW_TOLERANCE_MS. */
  checkJoinClock: async (
    id: string,
    uid: number,
  ): Promise<{ ok: boolean; skewMs: number | null }> => {
    const httpSkew = await httpSkewMs();
    if (httpSkew != null) {
      fsLog('clock guard (http) ←', { skewMs: httpSkew, tolerance: CLOCK_SKEW_TOLERANCE_MS });
      return { ok: Math.abs(httpSkew) <= CLOCK_SKEW_TOLERANCE_MS, skewMs: httpSkew };
    }
    // HTTP couldn't read the server time → Firestore probe, raced against a timeout. measureServerOffset
    // HANGS on a badly-wrong clock (never resolves) → the timeout wins → we block.
    let timedOut = false;
    const offset = await Promise.race<number>([
      liveApi.measureServerOffset(id, uid),
      new Promise<number>((resolve) => {
        setTimeout(() => {
          timedOut = true;
          resolve(Number.NaN);
        }, 6000);
      }),
    ]);
    if (timedOut) {
      fsLog('clock guard (Firestore stalled) → block', {});
      return { ok: false, skewMs: null };
    }
    fsLog('clock guard (Firestore) ←', { offset });
    return { ok: Math.abs(offset) <= CLOCK_SKEW_TOLERANCE_MS, skewMs: offset };
  },

  /** Live count of students who have ACTUALLY joined. Returns an unsubscribe. Used by the lobby
   *  "N joined" badge. In roster/hybrid the faculty pre-seeds the enrolled roster into this
   *  sub-collection, so counting every doc over-reports (e.g. "3 joined" when only 1 really joined —
   *  LIT-M-S-02). A real join writes status:"joined" (→ "completed"/"auto_submitted" as the student
   *  progresses); a pre-seeded-but-not-joined roster entry has none of those, so filter to them. */
  listenStudents: (id: string, cb: (students: LiveStudentDoc[]) => void): (() => void) =>
    firebase.firestore.onCollection<LiveStudentDoc>(studentsPath(id), (rows) => {
      const joined = rows.filter(
        (r) => r.status === 'joined' || r.status === 'completed' || r.status === 'auto_submitted',
      );
      fsLog(`students ← ${id}`, { total: rows.length, joined: joined.length });
      cb(joined);
    }),

  /** Master state listener (faculty control). Returns an unsubscribe. */
  listenMeta: (id: string, cb: (info: LiveMetaInfo | null) => void): (() => void) =>
    firebase.firestore.onDoc<LiveMetaInfo>(metaPath(id), (info) => {
      fsLog(
        `metadata/info ← ${id}`,
        info == null
          ? '(no doc)'
          : {
              current_question: info.current_question,
              status: info.status,
              auto_result: info.auto_result,
              publish_answer: info.publish_answer,
              reveal_ends_at: readableTs(info.reveal_ends_at),
              title: info.title,
            },
      );
      cb(info);
    }),

  /** One-shot read of the faculty control doc. Used to force a fresh sync on network reconnect —
   *  while offline the Firestore metadata stream goes idle and only wakes on the next WRITE, so a
   *  student who reconnected mid-question wouldn't advance until their own timer-end write woke it
   *  (LI-MOB-002). A read on reconnect wakes the stream AND returns the faculty's current question. */
  readMeta: (id: string): Promise<LiveMetaInfo | null> => {
    const p = firebase.firestore.getDoc<LiveMetaInfo>(metaPath(id));
    void p.then((info) =>
      fsLog(
        `metadata/info (read) ← ${id}`,
        info == null
          ? '(no doc)'
          : { current_question: info.current_question, status: info.status },
      ),
    );
    return p;
  },

  /** Per-question listener (live timelimit extensions). Returns an unsubscribe. */
  listenQuestion: (
    id: string,
    qid: string | number,
    cb: (q: LiveQuestionDoc | null) => void,
  ): (() => void) =>
    firebase.firestore.onDoc<LiveQuestionDoc>(questionPath(id, qid), (q) => {
      fsLog(
        `Questions/${qid} ← ${id}`,
        q == null
          ? '(no doc)'
          : {
              id: q.id,
              order: q.order,
              timelimit: q.timelimit,
              ques_published_time: readableTs(q.ques_published_time),
              options: (q.questions_options ?? q.options ?? []).length,
            },
      );
      cb(q);
    }),

  /** Write this student's answer for a question (server-stamped). Merge write. */
  writeAnswer: (
    id: string,
    qid: string | number,
    uid: number,
    a: { isCorrect: boolean; selectedOption: number | null; timeSpent: number },
  ): Promise<void> => {
    fsLog(`answer Q${qid}/u${uid} → ${id}`, {
      selected_option: a.selectedOption,
      is_correct: a.isCorrect,
      time_spent: a.timeSpent,
    });
    return firebase.firestore.setDoc<LiveAnswerDoc & { answered_at: unknown }>(
      answerPath(id, qid, uid),
      {
        answered_at: firebase.firestore.serverTimestamp(),
        is_correct: a.isCorrect,
        selected_option: a.selectedOption,
        time_spent: a.timeSpent,
        id: uid,
      },
    );
  },

  /** Read this student's answer doc for a question (for the live score chips). */
  readAnswer: async (
    id: string,
    qid: string | number,
    uid: number,
  ): Promise<LiveAnswerDoc | null> => {
    const ans = await firebase.firestore.getDoc<LiveAnswerDoc>(answerPath(id, qid, uid));
    fsLog(
      `answer Q${qid}/u${uid} ← ${id}`,
      ans == null
        ? '(no answer yet)'
        : {
            selected_option: ans.selected_option,
            is_correct: ans.is_correct,
            time_spent: ans.time_spent,
            answered_at: readableTs(ans.answered_at),
          },
    );
    return ans;
  },

  /** Final participation status write on end. Merge write. */
  setStudentStatus: (
    id: string,
    uid: number,
    student: LiveStudentDoc,
    status: LiveStudentStatus,
  ): Promise<void> =>
    firebase.firestore.setDoc<LiveStudentDoc>(studentPath(id, uid), {
      ...student,
      status,
      last_activity: '',
      reason: '',
    }),
};
