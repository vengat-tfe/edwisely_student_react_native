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
const lambda = apiFor(
  `https://ycngba0n0j.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}/liveAssessment`,
);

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
 *  Returns null when the question has no timelimit (untimed → treat as still running). */
export const remainingSecFor = (q: LiveQuestionDoc | null | undefined): number | null => {
  if (!q || q.timelimit == null) return null;
  const publishedMs = tsToMillis(q.ques_published_time);
  if (publishedMs == null) return q.timelimit; // not published yet → full time
  const passed = Math.floor((Date.now() - publishedMs) / 1000);
  return Math.max(0, q.timelimit - passed);
};

/** Lobby gate: given the faculty metadata, the ordered bank, and whether THIS student has an
 *  answer doc for the current question, decide whether to drop into the live runner or keep
 *  waiting on the lobby (with a reason for the wait copy).
 *  - completed                                   → enter (results)
 *  - not started (current_question 0)            → wait 'start'
 *  - unanswered & time remaining                 → enter (answer it live)
 *  - answered & answer published for it          → enter (show the reveal)
 *  - answered & not yet published                → wait 'answered'
 *  - unanswered & timed out (missed it)          → wait 'timeout' */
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
  const running = (() => {
    const r = remainingSecFor(q);
    return r == null || r > 0;
  })();
  const published = (info.auto_result ?? 0) === 1 && (info.publish_answer ?? -1) === n;
  if (answered) return published ? { enter: true } : { enter: false, reason: 'answered' };
  return running ? { enter: true } : { enter: false, reason: 'timeout' };
};

// ── Dev-only Firestore trace ──────────────────────────────────────────────────
// Human-readable log of every live Firestore listener snapshot + read/write, so the incoming
// data is visible in Metro while testing. No-op in production (logger gates on __DEV__).
const readableTs = (v: unknown): string | null => {
  const ms = tsToMillis(v);
  return ms == null ? null : new Date(ms).toISOString();
};
const fsLog = (label: string, data: unknown): void => logger.debug(`🔥 FS ${label}`, data);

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
