// Logs & outcomes endpoints. These live on the STUDENT remediation Lambda (its own
// API Gateway host — NOT the auth/app host), so we bind a scoped client to it. Same
// axios instance ⇒ the student JWT is attached and the {status,message,data} envelope
// + global error handling still apply. (FRONTEND_HANDOFF — student side.)
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  ApiCourseListItem,
  ApiEnvelope,
  CourseRef,
  ImproveLogData,
  LogTab,
  TrackDetail,
  TrackNote,
} from '../types';

// STUDENT remediation Lambda. The trailing stage (test/prod) is the single source in
// environments.ts (env.environment.appEnvironment).
const STUDENT_BASE_URL = `https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;

const sc = apiFor(STUDENT_BASE_URL);

// Dashboard Lambda — the same host the dashboard / catch-up / course modules read
// GET /getCourses from (the subject list carrying the csm+section+account id triple).
const DASH_BASE_URL = `https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const dash = apiFor(DASH_BASE_URL);

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const outcomesApi = {
  /**
   * GET /getImproveLog[?tab=] — stats + the outcome log. The web app omits the
   * param for 'all' and sends tab=from_insights / tab=my_practice for the filters.
   */
  getImproveLog: (tab: LogTab = 'all'): Promise<ImproveLogData> =>
    sc
      .get<
        ApiEnvelope<ImproveLogData>
      >('/getImproveLog', tab === 'all' ? undefined : { params: { tab } })
      .then(unwrap),

  /**
   * GET /getTrack?track_id= — the linked track's step list for the log drawer
   * ("TRACK PROGRESS" + the ticked steps, as on web). Same Lambda as the log, so
   * it stays here rather than reaching into the catch-up module.
   */
  getTrack: (trackId: number): Promise<TrackDetail> =>
    sc.get<ApiEnvelope<TrackDetail>>('/getTrack', { params: { track_id: trackId } }).then(unwrap),

  /**
   * GET /getNotes?track_id= — the student's saved note for a linked track, shown in
   * the log drawer's "Your notes from this track" section. Same Lambda as the log.
   */
  getNotes: (trackId: number): Promise<TrackNote> =>
    sc.get<ApiEnvelope<TrackNote>>('/getNotes', { params: { track_id: trackId } }).then(unwrap),

  /**
   * GET /getCourses (Dashboard Lambda) — the student's subjects with the csm+section+account
   * id triple. Used to resolve a `dest: 'course_study'` insight (which carries only `csm`)
   * into a CourseDetail deep-link. `data` may arrive as a bare array or `{ courses: [...] }`.
   */
  getCourses: (): Promise<CourseRef[]> =>
    dash
      .get<ApiEnvelope<ApiCourseListItem[] | { courses?: ApiCourseListItem[] }>>('/getCourses')
      .then((r) => {
        const raw = Array.isArray(r.data) ? r.data : (r.data?.courses ?? []);
        return raw.map((c) => ({
          csm: c.college_subject_mapping_id,
          sectionId: c.section_id,
          accountId: c.college_account_details?.[0]?.college_account_id ?? null,
          semesterId: c.semester_id ?? null,
        }));
      }),
};
