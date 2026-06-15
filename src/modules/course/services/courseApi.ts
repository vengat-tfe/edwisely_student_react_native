// Student Course Page endpoints. These live on a SEPARATE Lambda host (not the
// default @core/api base), so we bind a scoped, env-aware client with apiFor +
// pickByEnv (per CONVENTIONS) — same axios instance, so the Bearer token + global
// error handling still apply. Do NOT add this URL to environments.ts.
//
// Base: https://gz2jn716ig.execute-api.ap-south-1.amazonaws.com/{env}  (test | prod)
// Spec: FRONTEND_HANDOFF.md.
import { apiFor } from '@core/api';
import { pickByEnv } from '@core/config/env';

import type {
  ApiEnvelope,
  CourseOverview,
  PracticeTestsInfo,
  StudyContent,
  SubjectRef,
  TrackCardInput,
} from '../types';

const LAMBDA = 'https://gz2jn716ig.execute-api.ap-south-1.amazonaws.com';
const coursePage = apiFor(pickByEnv({ staging: `${LAMBDA}/test`, production: `${LAMBDA}/prod` }));

const subjectParams = ({ csmId, sectionId, accountId }: SubjectRef): Record<string, number> => ({
  college_subject_mapping_id: csmId,
  section_id: sectionId,
  ...(accountId ? { college_account_id: accountId } : {}),
});

export const courseApi = {
  // GET /getCourseOverview → syllabus tree, where-you-left, faculty, outcomes, stats.
  getOverview: (ref: SubjectRef): Promise<CourseOverview> =>
    coursePage
      .get<ApiEnvelope<CourseOverview>>('/getCourseOverview', { params: subjectParams(ref) })
      .then((res) => res.data),

  // GET /getStudyContent → units → topics → cards/simulations + materials.
  getStudyContent: (ref: SubjectRef): Promise<StudyContent> =>
    coursePage
      .get<ApiEnvelope<StudyContent>>('/getStudyContent', { params: subjectParams(ref) })
      .then((res) => res.data),

  // GET /getPracticeTestsInfo → in-progress / completed practice tests (csm only).
  getPracticeTests: (ref: SubjectRef): Promise<PracticeTestsInfo> =>
    coursePage
      .get<ApiEnvelope<PracticeTestsInfo>>('/getPracticeTestsInfo', {
        params: { college_subject_mapping_id: ref.csmId },
      })
      .then((res) => res.data),

  // POST /trackCardProgress → records time on a card (feeds where_u_left). Fire-and-forget.
  trackCardProgress: (input: TrackCardInput): Promise<unknown> =>
    coursePage.post<ApiEnvelope<unknown>>('/trackCardProgress', input).then((res) => res.data),
};
