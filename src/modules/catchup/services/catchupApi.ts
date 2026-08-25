// Catch-up (remediation) endpoints — STUDENT Lambda (its own API Gateway host, NOT
// the auth/app host). Same axios instance ⇒ the student JWT is attached and the
// {status,message,data} envelope + global error handling still apply.
// (FRONTEND_HANDOFF — student side §S1–S7.)
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  ApiEnvelope,
  BuildTrackBody,
  CatchupSubject,
  CompleteResult,
  CourseInsightsData,
  CsmUnits,
  MyTracks,
  QuestionResponse,
  RawCatchupSubject,
  StepProgress,
  Subject,
  SubmitAnswerBody,
  SubmitAnswerResult,
  TrackNote,
  TrackRunner,
  WeakTopicsData,
} from '../apiTypes';

// STUDENT remediation Lambda. Only the trailing stage differs (/test vs /prod).
const STUDENT_BASE_URL = `https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;

const sc = apiFor(STUDENT_BASE_URL);

// v2 dashboard host — the remediation API has no subject list of its own; the web
// app sources the picker + course-insight chips from GET /getCourses here.
const DASH_BASE_URL = `https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const dash = apiFor(DASH_BASE_URL);

// Concept-summary audio lambda — the read step's "Listen". Same host and endpoint the
// course page's deck viewer uses; scoped here rather than imported, since modules keep
// their own clients (CONVENTIONS — no cross-module service imports).
const AUDIO_BASE_URL = `https://7d22tqyvtf.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const audio = apiFor(AUDIO_BASE_URL);

interface CoursesEnvelope {
  data: {
    courses?: {
      college_subject_mapping_id: number;
      subject_name: string;
      semester_id?: number;
      section_id?: number;
      college_account_details?: { college_account_id?: number }[];
    }[];
  };
}

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const catchupApi = {
  /** The student's subjects (with csm) — GET /getCourses (v2 host), as on web. */
  getSubjects: (): Promise<Subject[]> =>
    dash.get<CoursesEnvelope>('/getCourses').then((r) => {
      // SC-045: /getCourses can return the SAME college_subject_mapping_id more than once,
      // which rendered two identical subject chips in Course Insights (the index-in-key at
      // the call site only silenced the React key warning — it didn't stop the dupe chip).
      // Dedupe by csm, keeping the first occurrence. (Distinct csm sharing a subject name
      // are genuinely different course mappings and are kept — as on web.)
      const seen = new Set<number>();
      return (r.data.courses ?? []).reduce<Subject[]>((acc, c) => {
        const csm = c.college_subject_mapping_id;
        if (seen.has(csm)) return acc;
        seen.add(csm);
        const accountId = c.college_account_details?.[0]?.college_account_id;
        acc.push({
          csm,
          name: c.subject_name,
          semesterId: typeof c.semester_id === 'number' ? c.semester_id : null,
          sectionId: typeof c.section_id === 'number' ? c.section_id : null,
          accountId: typeof accountId === 'number' ? accountId : null,
        });
        return acc;
      }, []);
    }),

  /**
   * GET /getCatchupSubjects — the "Start a catch-up" subject list, one row per
   * subject with its weak-topic count (web shows "160 weak topics observed" /
   * "on track"). Server-deduped + elective-aware, so no client-side dedupe here.
   *
   * Falls back to the /getCourses list (without counts) if this endpoint isn't
   * available on the current stage — the picker must never be left empty.
   */
  getCatchupSubjects: (): Promise<CatchupSubject[]> =>
    sc
      .get<ApiEnvelope<{ subjects?: RawCatchupSubject[] }>>('/getCatchupSubjects')
      .then(unwrap)
      .then((d) =>
        (d.subjects ?? []).map((s) => {
          const weakCount = typeof s.weak_count === 'number' ? s.weak_count : 0;
          return {
            csm: s.csm,
            name: s.subject_name,
            code: s.subject_code ?? null,
            weakCount,
            // Trust the server flag when sent; otherwise derive it from the count.
            onTrack: typeof s.on_track === 'boolean' ? s.on_track : weakCount === 0,
          };
        }),
      )
      .catch(() =>
        catchupApi.getSubjects().then((subs) =>
          // weakCount/onTrack null → the picker shows its generic subtitle, never a
          // wrong "On track" for a subject we have no weak data for.
          subs.map((s) => ({
            csm: s.csm,
            name: s.name,
            code: null,
            weakCount: null,
            onTrack: null,
          })),
        ),
      ),

  /** GET /getCourseInsights?csm= — the Course insights tab for one subject. */
  getCourseInsights: (csm: number): Promise<CourseInsightsData> =>
    sc.get<ApiEnvelope<CourseInsightsData>>('/getCourseInsights', { params: { csm } }).then(unwrap),

  /** S3 · GET /getTracks — my active + completed catch-up tracks. */
  getTracks: (): Promise<MyTracks> => sc.get<ApiEnvelope<MyTracks>>('/getTracks').then(unwrap),

  /** S1 · GET /getWeakTopics?csm= — the weak-topic picker for one subject. */
  getWeakTopics: (csm: number): Promise<WeakTopicsData> =>
    sc.get<ApiEnvelope<WeakTopicsData>>('/getWeakTopics', { params: { csm } }).then(unwrap),

  /**
   * GET /common/vr1/getUnitsBasedOnCsmIds?csm_ids= — the "All topics" picker source
   * (units → syllabus_groups → topics), same as the web app's All-topics tab. Lives
   * on the DEFAULT app host (env.apiBaseUrl), not the remediation Lambda.
   * ⚠️ Response is a BARE ARRAY (no envelope) per the practice-test handoff — normalize.
   */
  getAllTopics: (csm: number): Promise<CsmUnits[]> =>
    api
      .get<CsmUnits[] | ApiEnvelope<CsmUnits[]>>('/common/vr1/getUnitsBasedOnCsmIds', {
        params: { csm_ids: String(csm) },
      })
      .then((r) => (Array.isArray(r) ? r : (r.data ?? []))),

  /** S2 · POST /buildTrack — build + return the runner. */
  buildTrack: (body: BuildTrackBody): Promise<TrackRunner> =>
    sc.post<ApiEnvelope<TrackRunner>>('/buildTrack', body).then(unwrap),

  /** S4 · GET /getTrack?track_id= — the runner. */
  getTrack: (trackId: number): Promise<TrackRunner> =>
    sc.get<ApiEnvelope<TrackRunner>>('/getTrack', { params: { track_id: trackId } }).then(unwrap),

  /** S5 · POST /markStep — complete a read step. */
  markStep: (body: {
    track_id: number;
    step_id: number;
    watch_pct?: number | null;
  }): Promise<StepProgress> => sc.post<ApiEnvelope<StepProgress>>('/markStep', body).then(unwrap),

  /**
   * POST /submitAnswer — commit + lock ONE answer as it's given (per-question).
   * The response reveals the key for that question only; re-submitting → 409.
   */
  submitAnswer: (body: SubmitAnswerBody): Promise<SubmitAnswerResult> =>
    sc.post<ApiEnvelope<SubmitAnswerResult>>('/submitAnswer', body).then(unwrap),

  /**
   * S5 · POST /submitPractice — finalize the practice set. `responses` is OPTIONAL
   * now (answers are already saved per-question via submitAnswer; the server scores
   * from the locked picks). Still sent as a legacy fallback.
   */
  submitPractice: (body: {
    track_id: number;
    step_id: number;
    responses?: QuestionResponse[];
  }): Promise<StepProgress> =>
    sc.post<ApiEnvelope<StepProgress>>('/submitPractice', body).then(unwrap),

  /**
   * S5 · POST /submitCheckpoint — finalize the graded quiz (baseline or recheck).
   * `responses` is OPTIONAL (see submitPractice). A recheck finalize returns `summary`.
   */
  submitCheckpoint: (body: {
    track_id: number;
    step_id: number;
    responses?: QuestionResponse[];
  }): Promise<StepProgress> =>
    sc.post<ApiEnvelope<StepProgress>>('/submitCheckpoint', body).then(unwrap),

  /** S6 · POST /completeTrack — finalize + lift. */
  completeTrack: (body: { track_id: number }): Promise<CompleteResult> =>
    sc.post<ApiEnvelope<CompleteResult>>('/completeTrack', body).then(unwrap),

  /** GET /getNotes?track_id= — the student's server-saved note for a track. */
  getNotes: (trackId: number): Promise<TrackNote> =>
    sc.get<ApiEnvelope<TrackNote>>('/getNotes', { params: { track_id: trackId } }).then(unwrap),

  /** POST /saveNotes — upsert the student's note for a track (autosaved from the panel). */
  saveNotes: (body: { track_id: number; body: string }): Promise<TrackNote> =>
    sc.post<ApiEnvelope<TrackNote>>('/saveNotes', body).then(unwrap),

  /**
   * POST /concept_summary/generateConceptSummaryAudio (audio lambda) → mp3 url for a
   * concept card's summary in the chosen language. `tcs_id` is the card's own
   * topic_concept_summary_id. Returns null when the card has no audio to serve.
   */
  generateConceptSummaryAudio: (
    tcsId: number,
    language: string,
    forceRegenerate = false,
  ): Promise<string | null> =>
    audio
      .post<
        ApiEnvelope<{ audio_url?: string | null; url?: string | null }>
      >('/concept_summary/generateConceptSummaryAudio', { tcs_id: tcsId, force_regenerate: forceRegenerate, language })
      .then((r) => r.data?.audio_url ?? r.data?.url ?? null),
};
