// Catch-up (remediation) endpoints — STUDENT Lambda (its own API Gateway host, NOT
// the auth/app host). Same axios instance ⇒ the student JWT is attached and the
// {status,message,data} envelope + global error handling still apply.
// (FRONTEND_HANDOFF — student side §S1–S7.)
import { apiFor } from '@core/api';
import { pickByEnv } from '@core/config/env';

import type {
  ApiEnvelope,
  BuildTrackBody,
  CompleteResult,
  MyTracks,
  QuestionResponse,
  StepProgress,
  Subject,
  TrackRunner,
  WeakTopicsData,
} from '../apiTypes';

// STUDENT remediation Lambda. Only the trailing stage differs (/test vs /prod).
const STUDENT_BASE_URL = pickByEnv({
  staging: 'https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/test',
  production: 'https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/prod',
});

const sc = apiFor(STUDENT_BASE_URL);

// v2 dashboard host — the remediation API has no getSubjects, so the picker reuses
// the Activity Wall's subject facet (the common subjects-with-csm source in the app).
const DASH_BASE_URL = 'https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/test';
const dash = apiFor(DASH_BASE_URL);

interface WallCountsEnvelope {
  data: { counts?: { subjects?: { college_subject_mapping_id: number; subject_name: string }[] } };
}

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const catchupApi = {
  /** The student's subjects (with csm) — from /getActivityWall counts (v2 host). */
  getSubjects: (): Promise<Subject[]> =>
    dash
      .get<WallCountsEnvelope>('/getActivityWall', { params: { page: 1, page_size: 1 } })
      .then((r) =>
        (r.data.counts?.subjects ?? []).map((s) => ({
          csm: s.college_subject_mapping_id,
          name: s.subject_name,
        })),
      ),

  /** S3 · GET /getTracks — my active + completed catch-up tracks. */
  getTracks: (): Promise<MyTracks> => sc.get<ApiEnvelope<MyTracks>>('/getTracks').then(unwrap),

  /** S1 · GET /getWeakTopics?csm= — the weak-topic picker for one subject. */
  getWeakTopics: (csm: number): Promise<WeakTopicsData> =>
    sc.get<ApiEnvelope<WeakTopicsData>>('/getWeakTopics', { params: { csm } }).then(unwrap),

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

  /** S5 · POST /submitPractice — server scores the MCQ set. */
  submitPractice: (body: {
    track_id: number;
    step_id: number;
    responses: QuestionResponse[];
  }): Promise<StepProgress> =>
    sc.post<ApiEnvelope<StepProgress>>('/submitPractice', body).then(unwrap),

  /** S5 · POST /submitCheckpoint — server scores the graded quiz (baseline or recheck). */
  submitCheckpoint: (body: {
    track_id: number;
    step_id: number;
    responses: QuestionResponse[];
  }): Promise<StepProgress> =>
    sc.post<ApiEnvelope<StepProgress>>('/submitCheckpoint', body).then(unwrap),

  /** S6 · POST /completeTrack — finalize + lift. */
  completeTrack: (body: { track_id: number }): Promise<CompleteResult> =>
    sc.post<ApiEnvelope<CompleteResult>>('/completeTrack', body).then(unwrap),
};
