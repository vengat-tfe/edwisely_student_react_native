// Live Survey backend — two channels the client keeps in sync. Firestore
// (`live_surveys/{survey_id}_{code}`) drives the live room and the backend never
// touches it; REST (`/live_survey/*` on the normal student API host, no Lambda) is
// the permanent record. A join is validateCode AND the Firestore join doc; an answer
// is the Firestore answer doc (awaited, the UI trusts it) AND submitAnswer
// (fire-and-forget). All Firestore access goes through the @core/firebase seam.
import { ApiError, api } from '@core/api';
import { firebase } from '@core/firebase';
import { logger } from '@core/utils';

import type {
  Envelope,
  SubmitAnswerBody,
  SurveyAnswerDoc,
  SurveyMetaDoc,
  SurveyQuestionDoc,
  SurveyResultData,
  SurveyStudentDoc,
  ValidateCodeData,
} from './liveSurveyTypes';

/** A REST call that came back with a non-200 body `status`. `message` is user-facing. */
export class SurveyApiError extends Error {}

const unwrap = <T>(body: Envelope<T>): T => {
  if (body.status !== 200 || body.data == null) {
    throw new SurveyApiError(body.message || 'Something went wrong. Please try again.');
  }
  return body.data;
};

/**
 * The backend's own rejection text ("This survey is already completed!", "You are not
 * enrolled for this survey." …). The API client turns an in-body error status into an
 * ApiError carrying that text in `details`.
 */
export const surveyErrorMessage = (e: unknown, fallback: string): string => {
  if (e instanceof SurveyApiError) return e.message;
  if (e instanceof ApiError && typeof e.details === 'string' && e.details.trim()) return e.details;
  return fallback;
};

// ── Firestore paths ──────────────────────────────────────────────────────────
// Capital Q in `Questions`, lowercase `students` / `metadata` — literal segments.
export const sessionId = (surveyId: number, code: number | string): string => `${surveyId}_${code}`;
const root = (sid: string): string => `live_surveys/${sid}`;
const metaPath = (sid: string): string => `${root(sid)}/metadata/info`;
const questionsPath = (sid: string): string => `${root(sid)}/Questions`;
const answersPath = (sid: string, qid: number): string => `${questionsPath(sid)}/${qid}/students`;
const answerPath = (sid: string, qid: number, uid: number): string =>
  `${answersPath(sid, qid)}/${uid}`;
const studentsPath = (sid: string): string => `${root(sid)}/students`;
const studentPath = (sid: string, uid: number): string => `${studentsPath(sid)}/${uid}`;

/** Firestore Timestamp | millis | ISO → millis. */
export const tsToMillis = (v: unknown): number | null => {
  if (v == null) return null;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  const o = v as { toMillis?: () => number; seconds?: number };
  if (typeof o.toMillis === 'function') return o.toMillis();
  if (typeof o.seconds === 'number') return o.seconds * 1000;
  return null;
};

const fsLog = (label: string, data: unknown): void => logger.debug(`🔥 LS ${label}`, data);

export const liveSurveyApi = {
  // ── REST ───────────────────────────────────────────────────────────────────
  /** Validates the code, applies the audience gate and records the join server-side. */
  validateCode: async (code: string): Promise<ValidateCodeData> =>
    unwrap(
      await api.get<Envelope<ValidateCodeData>>(
        `/live_survey/validateCode?code=${encodeURIComponent(code)}`,
      ),
    ),

  /** Reporting-only re-entry counter, sent when the student backs out. Never surfaced. */
  updateSeenStatus: (surveyId: number): void => {
    void api.get(`/live_survey/updateSeenStatus?survey_id=${surveyId}`).catch(() => undefined);
  },

  /** Durable record of one answer. Fire-and-forget — a failure never blocks the student. */
  submitAnswer: (body: SubmitAnswerBody): void => {
    void api
      .post('/live_survey/submitAnswer', body)
      .catch((e) => logger.warn('[live-survey] submitAnswer failed', e));
  },

  /** Marks this student's participation finished once the session is completed. */
  endStudentSurvey: (surveyId: number): void => {
    void api.post('/live_survey/endStudentSurvey', { survey_id: surveyId }).catch(() => undefined);
  },

  /** This student's answers plus the class-wide distribution, once the session has ended. */
  getResult: async (surveyId: number): Promise<SurveyResultData> =>
    unwrap(
      await api.get<Envelope<SurveyResultData>>(
        `/live_survey/getLiveSurveyResult?survey_id=${surveyId}`,
      ),
    ),

  // ── Firestore · writes ─────────────────────────────────────────────────────
  /**
   * The join doc — what puts the student in the faculty lobby. Merge write, and a
   * rejoin must keep the original `joined_at`, so it is only stamped the first time.
   */
  writeJoin: async (
    sid: string,
    uid: number,
    student: { name: string; roll_number: string },
  ): Promise<void> => {
    const existing = await firebase.firestore
      .getDoc<SurveyStudentDoc>(studentPath(sid, uid))
      .catch(() => null);
    await firebase.firestore.setDoc<SurveyStudentDoc>(studentPath(sid, uid), {
      id: String(uid),
      name: student.name,
      roll_number: student.roll_number,
      status: 'joined',
      ...(existing?.joined_at ? {} : { joined_at: firebase.firestore.serverTimestamp() }),
    });
    fsLog(`join → ${sid}`, { uid });
  },

  /**
   * Device → Firestore server clock offset (ms). The timer is derived from the
   * server-stamped `ques_published_time`, so a phone whose clock is a few seconds
   * off would otherwise lock early or late. Round-trip midpoint; 0 on any failure.
   */
  measureServerOffset: async (sid: string, uid: number): Promise<number> => {
    const path = studentPath(sid, uid);
    const t0 = Date.now();
    try {
      await firebase.firestore.setDoc<Partial<SurveyStudentDoc>>(path, {
        client_clock_ping: firebase.firestore.serverTimestamp(),
      });
      const doc = await firebase.firestore.getDoc<SurveyStudentDoc>(path);
      const serverMs = tsToMillis(doc?.client_clock_ping ?? null);
      if (serverMs == null) return 0;
      const t1 = Date.now();
      return Math.round(serverMs - (t0 + t1) / 2);
    } catch {
      return 0;
    }
  },

  /** The answer doc the live room tallies. Awaited — the UI locks only once it lands. */
  writeAnswer: (
    sid: string,
    qid: number,
    uid: number,
    a: { option_id: number | null; answer_text: string | null; time_spent: number },
  ): Promise<void> => {
    fsLog(`answer Q${qid} → ${sid}`, a);
    return firebase.firestore.setDoc<SurveyAnswerDoc>(answerPath(sid, qid, uid), {
      id: String(uid),
      answered_at: firebase.firestore.serverTimestamp(),
      ...a,
    });
  },

  /** This student's own answer doc for one question (null when none). */
  readAnswer: (sid: string, qid: number, uid: number): Promise<SurveyAnswerDoc | null> =>
    firebase.firestore.getDoc<SurveyAnswerDoc>(answerPath(sid, qid, uid)),

  /** A re-opened question: drop the stale answer so faculty's tallies stop counting it. */
  deleteAnswer: (sid: string, qid: number, uid: number): Promise<void> =>
    firebase.firestore.deleteDoc(answerPath(sid, qid, uid)),

  // ── Firestore · listeners (each returns an unsubscribe) ────────────────────
  listenMeta: (sid: string, cb: (m: SurveyMetaDoc | null) => void): (() => void) =>
    firebase.firestore.onDoc<SurveyMetaDoc>(metaPath(sid), (m) => {
      fsLog(`metadata ← ${sid}`, m);
      cb(m);
    }),

  /** The whole question list — also carries each question's clock fields. */
  listenQuestions: (sid: string, cb: (qs: SurveyQuestionDoc[]) => void): (() => void) =>
    firebase.firestore.onCollection<SurveyQuestionDoc>(questionsPath(sid), (qs) => {
      fsLog(`Questions ← ${sid}`, {
        count: qs.length,
        clocks: qs.map((q) => ({
          id: q.id,
          order: q.order,
          published: tsToMillis(q.ques_published_time),
          timelimit: q.timelimit,
        })),
      });
      cb(qs);
    }),

  /** Every answer doc for one question — this student's own lock state + the class tally. */
  listenAnswers: (sid: string, qid: number, cb: (docs: SurveyAnswerDoc[]) => void): (() => void) =>
    firebase.firestore.onCollection<SurveyAnswerDoc>(answersPath(sid, qid), cb),

  /** Lobby "N joined" — a joiner counts while `joined` or `in-progress`. */
  listenJoined: (sid: string, cb: (count: number) => void): (() => void) =>
    firebase.firestore.onCollection<SurveyStudentDoc>(studentsPath(sid), (rows) =>
      cb(rows.filter((r) => r.status === 'joined' || r.status === 'in-progress').length),
    ),
};
