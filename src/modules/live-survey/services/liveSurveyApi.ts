// Live Survey backend — two channels the client keeps in sync. Firestore
// (`live_surveys/{survey_id}_{code}`) drives the live room and the backend never
// touches it; REST (`/live_survey/*` on the normal student API host, no Lambda) is
// the permanent record. A join is validateCode AND the Firestore join doc; an answer
// is the Firestore answer doc (awaited, the UI trusts it) AND submitAnswer
// (fire-and-forget). All Firestore access goes through the @core/firebase seam.
import { ApiError, api } from '@core/api';
import { env } from '@core/config/env';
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
const questionPath = (sid: string, qid: number): string => `${questionsPath(sid)}/${qid}`;
const answersPath = (sid: string, qid: number): string => `${questionsPath(sid)}/${qid}/students`;
/** Faculty answering a colleague's survey write here, in their own collection beside
 *  the students'. The live tally has to read both or it disagrees with the stored
 *  results, which the backend aggregates across the two. */
const facultyAnswersPath = (sid: string, qid: number): string =>
  `${questionsPath(sid)}/${qid}/faculty`;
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
const readableTs = (v: unknown): string | null => {
  const ms = tsToMillis(v);
  return ms == null ? null : new Date(ms).toISOString();
};

// ── Timer math — same model as Live Interactive Teaching's remainingSecFor ─────
// The faculty publishes `ques_published_time` a few seconds AHEAD for the get-ready lead-in, so
// `remaining` legitimately exceeds the timelimit by that lead. Beyond this cap the device clock
// must be wrong (set to the past), so we fall back to a full timelimit instead of an absurd timer.
const MAX_GETREADY_LEAD_SEC = 120;

/**
 * How far ahead the faculty opens a question — the "get ready" gap between questions.
 *
 * It is fixed on the host (there is no setting for it) and the host clamps its own countdown to
 * it, so the lead-in shown here is clamped to the same ceiling. Rounding alone is not enough:
 * a device sitting a little over half a second behind the server still rounds 10.6 up to 11, and
 * a student reading 11 beside a faculty reading 10 is exactly what was reported.
 */
const QUESTION_TRANSITION_SEC = 10;

/** Seconds allowed for a question: its own `timelimit`, else the session default; null = untimed. */
export const timelimitOf = (q: SurveyQuestionDoc, defaultSeconds: number): number | null => {
  if ((q.timelimit ?? 0) > 0) return q.timelimit!;
  return defaultSeconds > 0 ? defaultSeconds : null;
};

/**
 * Seconds left, ROUNDED UP: ceil((timelimit·1000 − (now − ques_published_time)) / 1000), clamped
 * to 0 — so it reaches 0 exactly when the full timelimit has elapsed (the expiry trigger). The
 * clock shown to the student is one less (the hook's `timeLeft`), i.e. a 60s question reads 0:59
 * from its first instant and 0:00 during its final second. Above the timelimit = the get-ready
 * lead-in (`remaining − timelimit` = whole seconds until it starts). `nowMs` is the server-synced
 * clock (device + measured offset); a paused question is frozen at `paused_at`.
 * null = untimed; not yet published = the full timelimit.
 */
export const remainingSecFor = (
  q: SurveyQuestionDoc | null | undefined,
  defaultSeconds: number,
  nowMs: number = Date.now(),
): number | null => {
  if (!q) return null;
  const limit = timelimitOf(q, defaultSeconds);
  if (limit == null) return null;
  const publishedMs = tsToMillis(q.ques_published_time);
  if (publishedMs == null) return limit;
  const pausedMs = q.is_paused ? tsToMillis(q.paused_at) : null;
  const leftMs = limit * 1000 - ((pausedMs ?? nowMs) - publishedMs);
  if (leftMs <= 0) return 0;
  // Anything above the timelimit is the lead-in between questions, and it is ROUNDED rather than
  // ceiled, then clamped to the gap the host actually uses. Ceiling turned a ten-second lead-in
  // into "11" whenever a few hundred milliseconds of jitter survived the offset measurement;
  // rounding reads the intended whole second, and the clamp covers the rest of the skew so the
  // two screens can never disagree. The answering countdown below still ceils, so a question
  // never looks like it has less time left than it really has.
  const leadMs = leftMs - limit * 1000;
  if (leadMs > 0) {
    const leadSec = Math.round(leadMs / 1000);
    // A lead this long is a wrong device clock, not a scheduled gap — show the question as open
    // rather than a countdown that would never reach zero.
    if (leadSec > MAX_GETREADY_LEAD_SEC) return limit;
    return limit + Math.min(QUESTION_TRANSITION_SEC, leadSec);
  }
  return Math.ceil(leftMs / 1000);
};

/** Mid-session clock guard: the (offset-corrected) device clock is far BEFORE the publish time,
 *  which can only mean the device date was moved back after joining. */
export const clockLooksWrong = (
  q: SurveyQuestionDoc | null | undefined,
  defaultSeconds: number,
  nowMs: number,
): boolean => {
  if (!q || timelimitOf(q, defaultSeconds) == null) return false;
  const publishedMs = tsToMillis(q.ques_published_time);
  if (publishedMs == null) return false;
  return (nowMs - publishedMs) / 1000 < -MAX_GETREADY_LEAD_SEC;
};

// ── Join clock guard ─────────────────────────────────────────────────────────
// Largest device↔server skew allowed before entry is refused (same tolerance as LIT).
const CLOCK_SKEW_TOLERANCE_MS = 60_000;

/** Device→server skew (ms) from the `Date` header of the survey host's existing validateCode
 *  endpoint (a bogus code — only the header is read). Works with a badly-wrong device clock and
 *  can never hang. null on any failure (the caller then falls back to the Firestore probe). */
const httpSkewMs = async (timeoutMs = 6000): Promise<number | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const base = env.apiBaseUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/live_survey/validateCode?code=__clockcheck__`, {
      method: 'GET',
      signal: controller.signal,
    });
    const t1 = Date.now();
    const dateHeader = res.headers.get('date');
    const serverMs = dateHeader ? Date.parse(dateHeader) : NaN;
    if (Number.isNaN(serverMs)) return null;
    return Math.round(serverMs - (t0 + t1) / 2);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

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

  // ── Firestore · reads ──────────────────────────────────────────────────────
  /** One-time read of the question bank, sorted by `order` (current_question indexes into it). */
  readQuestions: async (sid: string): Promise<SurveyQuestionDoc[]> => {
    const qs = await firebase.firestore.queryCollection<SurveyQuestionDoc>(questionsPath(sid));
    const sorted = [...qs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    fsLog(`Questions bank ← ${sid}`, {
      count: sorted.length,
      questions: sorted.map((q) => ({
        id: q.id,
        kind: q.kind,
        order: q.order,
        timelimit: q.timelimit,
      })),
    });
    return sorted;
  },

  /** One-shot read of the faculty control doc — forces a fresh sync on network reconnect. */
  readMeta: (sid: string): Promise<SurveyMetaDoc | null> =>
    firebase.firestore.getDoc<SurveyMetaDoc>(metaPath(sid)),

  /**
   * JOIN clock guard: is the device clock close enough to the server clock to enter?
   * `skewMs = server − device`; null = detected via a Firestore stall (amount unknown).
   * HTTP first (never hangs, works with a badly-wrong clock); else the Firestore probe raced
   * against a timeout — a stall there is itself proof the clock is broken. A clean failure → ok.
   */
  checkJoinClock: async (
    sid: string,
    uid: number,
  ): Promise<{ ok: boolean; skewMs: number | null }> => {
    const httpSkew = await httpSkewMs();
    if (httpSkew != null) {
      fsLog('clock guard (http) ←', { skewMs: httpSkew });
      return { ok: Math.abs(httpSkew) <= CLOCK_SKEW_TOLERANCE_MS, skewMs: httpSkew };
    }
    let timedOut = false;
    const offset = await Promise.race<number>([
      liveSurveyApi.measureServerOffset(sid, uid),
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
    // Tried more than once. A single attempt that came back without a resolved
    // timestamp — a cached read, a write still in flight — returned 0, which does not
    // mean "no drift", it means "not measured": the countdown then ran on the device's
    // own clock and a phone a few seconds out showed a lead-in nobody else saw.
    for (let attempt = 0; attempt < 3; attempt++) {
      const t0 = Date.now();
      try {
        await firebase.firestore.setDoc<Partial<SurveyStudentDoc>>(path, {
          client_clock_ping: firebase.firestore.serverTimestamp(),
        });
        const doc = await firebase.firestore.getDoc<SurveyStudentDoc>(path);
        const serverMs = tsToMillis(doc?.client_clock_ping ?? null);
        if (serverMs != null) {
          const t1 = Date.now();
          const offset = Math.round(serverMs - (t0 + t1) / 2);
          fsLog(`clock offset ← ${sid}`, {
            serverMs,
            roundTripMs: t1 - t0,
            offset,
            attempt: attempt + 1,
          });
          return offset;
        }
      } catch {
        // fall through to the next attempt
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    fsLog(`clock offset unresolved ← ${sid}`, {});
    return 0;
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

  /** Final participation status once the session has ended. Merge write. */
  setStudentStatus: (sid: string, uid: number, status: string): Promise<void> =>
    firebase.firestore.setDoc<Partial<SurveyStudentDoc>>(studentPath(sid, uid), { status }),

  // ── Firestore · listeners (each returns an unsubscribe) ────────────────────
  /** Master state listener (faculty control). */
  listenMeta: (sid: string, cb: (m: SurveyMetaDoc | null) => void): (() => void) =>
    firebase.firestore.onDoc<SurveyMetaDoc>(metaPath(sid), (m) => {
      fsLog(
        `metadata ← ${sid}`,
        m == null
          ? '(no doc)'
          : {
              current_question: m.current_question,
              status: m.status,
              reveal_results: m.reveal_results,
              reveal_ends_at: readableTs(m.reveal_ends_at),
              pacing: m.pacing,
            },
      );
      cb(m);
    }),

  /** Per-question listener — live timelimit extensions, pause/resume, publish time. */
  listenQuestion: (
    sid: string,
    qid: number,
    cb: (q: SurveyQuestionDoc | null) => void,
  ): (() => void) =>
    firebase.firestore.onDoc<SurveyQuestionDoc>(questionPath(sid, qid), (q) => {
      fsLog(
        `Questions/${qid} ← ${sid}`,
        q == null
          ? '(no doc)'
          : {
              id: q.id,
              kind: q.kind,
              timelimit: q.timelimit,
              ques_published_time: readableTs(q.ques_published_time),
              is_paused: q.is_paused,
              paused_at: readableTs(q.paused_at),
            },
      );
      cb(q);
    }),

  /**
   * Every answer doc for one question — this student's own lock state + the class tally.
   *
   * Both collections, students AND faculty. The live percentages used to count students
   * only while the results page counted everyone, so the same question showed one split
   * during the survey and another after it.
   */
  listenAnswers: (
    sid: string,
    qid: number,
    cb: (docs: SurveyAnswerDoc[]) => void,
  ): (() => void) => {
    let students: SurveyAnswerDoc[] = [];
    let faculty: SurveyAnswerDoc[] = [];
    const emit = (): void => cb([...students, ...faculty]);
    const offS = firebase.firestore.onCollection<SurveyAnswerDoc>(answersPath(sid, qid), (rows) => {
      students = rows.map((r) => ({ ...r, side: 'student' as const }));
      emit();
    });
    const offF = firebase.firestore.onCollection<SurveyAnswerDoc>(
      facultyAnswersPath(sid, qid),
      (rows) => {
        faculty = rows.map((r) => ({ ...r, side: 'faculty' as const }));
        emit();
      },
    );
    return () => {
      offS();
      offF();
    };
  },

  /** Lobby "N joined" — a joiner counts while `joined` or `in-progress`. */
  listenJoined: (sid: string, cb: (count: number) => void): (() => void) =>
    firebase.firestore.onCollection<SurveyStudentDoc>(studentsPath(sid), (rows) =>
      cb(rows.filter((r) => r.status === 'joined' || r.status === 'in-progress').length),
    ),
};
