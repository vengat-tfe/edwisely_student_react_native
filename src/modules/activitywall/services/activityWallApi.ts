// Student Activity Wall API. Scoped to its own API-Gateway via apiFor() — token
// injection + the in-body-status error handling come for free from @core/api
// (response envelope is { status, message, data }). All API→view-model mapping
// lives in ONE place (`map`), so any backend shape drift is a one-function fix.
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { toFeedbackSubjects } from '@modules/feedbacks';

import type { ActivityStatus, ButtonPhase, FacultyItem, StatusPillKey } from '../types';

// student_base from the "Edwisely — v2 Dashboard APIs" Postman collection. The env stage
// (test/prod) is the single source in environments.ts (env.environment.appEnvironment).
const WALL = 'https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com';
const wall = apiFor(`${WALL}/${env.environment.appEnvironment}`);

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

/** One activity from getActivityWall. Loose/optional — consumed only by `map`. */
interface RawActivity {
  activity_id: number;
  feature_id: number;
  display_name?: string;
  activity_name?: string;
  subject_name?: string;
  college_subject_mapping_id: number;
  /** Live (feature 2/10) join code — lets us join THAT session directly. Null for non-live. */
  code?: number | string | null;
  start_time?: string | null;
  end_time?: string | null;
  // Case Study only: the selection window. Non-null ONLY for allocation_mode
  // 'student_choose' (the picker); null for faculty-allotted modes.
  selection_deadline_start?: string | null;
  selection_deadline_end?: string | null;
  time_limit?: number | null;
  questions_count?: number | null;
  marks?: number | null;
  score?: number | null;
  score_percentage?: number | null;
  // Phase model (split): activity lifecycle · student progress · the CTA to show.
  activity_phase?: string;
  activity_phase_label?: string;
  student_phase?: string | null;
  student_phase_label?: string | null;
  // Server-computed status pill — the source of truth for the pill (see §1 of the API doc).
  student_status_pill?: string | null;
  student_status_pill_display?: string | null;
  button_phase?: ButtonPhase | null;
  button_phase_label?: string | null;
  attempted?: boolean;
  submitted?: boolean;
  graded?: boolean;
  reopened?: boolean;
  results_released?: boolean;
  seen_results?: boolean;
  faculty_name?: string | null;
  // Case Study (feature 34): false while the faculty is still forming groups for an ongoing case.
  all_groups_allocated?: boolean;
  // Announcement (feature 26) fields.
  description?: string | null;
  priority?: number | string | null;
  is_read?: boolean | number;
  attachments?: { name: string; extension: string; url: string }[] | null;
  // Unit Feedback (feature 7): the unit the feedback belongs to.
  unit_id?: number | null;
  // Subject Feedback (feature 8): one entry per subject/faculty being rated.
  subjects_list?:
    | { id: number; subject_name?: string | null; taught_by?: string | null; submitted?: number }[]
    | null;
  // True when this activity is already in the student's My Planner — drives the card's ✓ (vs +).
  // Served in the getActivityWall payload, so no separate getTasksData call is needed.
  in_planner?: boolean | null;
}

interface RawCounts {
  subjects?: { college_subject_mapping_id: number; subject_name: string; count: number }[];
  misc?: { college_subject_mapping_id: number | null; subject_name: string; count: number } | null;
  phase?: { all?: number; to_do?: number; graded?: number };
}

interface RawWallData {
  activities: RawActivity[];
  total: number;
  page: number;
  page_size: number;
  counts?: RawCounts;
}

/** One subject in the filter row, with its activity count for this semester. */
export interface SubjectCount {
  id: number;
  name: string;
  count: number;
}

/** Filter-bar facets returned alongside the page (same for every page). */
export interface WallCounts {
  subjects: SubjectCount[];
  /** College-wide bucket (college_subject_mapping_id IS NULL), queried via misc=1. */
  misc: { count: number } | null;
  phase: { all: number; to_do: number; graded: number };
}

const mapCounts = (c?: RawCounts): WallCounts => ({
  subjects: (c?.subjects ?? []).map((s) => ({
    id: s.college_subject_mapping_id,
    name: s.subject_name,
    count: s.count,
  })),
  misc: c?.misc ? { count: c.misc.count } : null,
  phase: {
    all: c?.phase?.all ?? 0,
    to_do: c?.phase?.to_do ?? 0,
    graded: c?.phase?.graded ?? 0,
  },
});

// Fallback CTA label if the backend omits button_phase_label for a known button_phase.
const BTN_FALLBACK: Record<ButtonPhase, string> = {
  start_test: 'Start',
  resume_test: 'Resume',
  view_results: 'View Results',
  view_test_disabled: 'View Test',
  awaiting_results: 'Awaiting Results',
};

const map = (a: RawActivity): FacultyItem => {
  const status = (a.activity_phase ?? 'completed') as ActivityStatus;
  // Button text = the backend CTA label when there's a button_phase; else the student's state.
  const activityLabel = a.activity_phase_label ?? '';
  const buttonPhase: ButtonPhase | null = a.button_phase ?? null;
  const action = buttonPhase
    ? (a.button_phase_label ?? BTN_FALLBACK[buttonPhase])
    : status === 'upcoming'
      ? activityLabel
      : (a.student_phase_label ?? activityLabel);
  return {
    id: String(a.activity_id),
    activityId: a.activity_id,
    featureId: a.feature_id,
    code: a.code != null ? String(a.code) : null,
    // Feature 10 is always a Live Survey — the backend's display_name reads as the live
    // assessment label for it, so the survey flow shows its own name.
    type: a.feature_id === 10 ? 'Live Survey' : (a.display_name ?? 'Activity'),
    from: (a.faculty_name ?? '').trim() || 'Faculty',
    course: a.subject_name ?? '',
    courseId: a.college_subject_mapping_id,
    title: a.activity_name ?? '',
    start: a.start_time ?? null,
    end: a.end_time ?? null,
    selectionStart: a.selection_deadline_start ?? null,
    selectionEnd: a.selection_deadline_end ?? null,
    mins: a.time_limit ? Math.round(a.time_limit / 60) : null,
    questions: a.questions_count ?? null,
    status,
    statusPill: (a.student_status_pill ?? null) as StatusPillKey | null,
    statusPillDisplay: a.student_status_pill_display ?? null,
    phaseLabel: activityLabel,
    studentPhase: a.student_phase ?? null,
    studentPhaseLabel: a.student_phase_label ?? '',
    attempted: !!a.attempted,
    submitted: !!a.submitted,
    graded: !!a.graded,
    reopened: !!a.reopened,
    resultsReleased: !!a.results_released,
    seenResults: !!a.seen_results,
    score: a.score ?? null,
    scorePercentage: a.score_percentage ?? null,
    marks: a.marks ?? null,
    buttonPhase,
    action,
    priority: a.priority ?? null,
    // Announcement (feature 26) read status is tracked in `seen_results` (the backend's canonical
    // read flag for notifications), not the generic `is_read`. Other features don't use isRead.
    isRead: a.feature_id === 26 ? !!a.seen_results : !!a.is_read,
    description: a.description ?? '',
    attachments: (a.attachments ?? []).filter((f) => f && f.url),
    allGroupsAllocated: a.all_groups_allocated !== false, // default true for non-case-study feeds
    unitId: a.unit_id ?? null,
    feedbackSubjects: toFeedbackSubjects(a.subjects_list),
    inPlanner: a.in_planner === true,
  };
};

export interface WallParams {
  /** all = everything · to_do = upcoming+ongoing not attempted · graded = attempted/ended. */
  phase: 'all' | 'to_do' | 'graded';
  page: number;
  pageSize?: number;
  /** Omit → backend uses the student's current semester. */
  semesterId?: number;
  /** college_subject_mapping_id — single-subject filter. */
  courseId?: number;
  /** Pass true for college-wide activities (misc=1); bypasses the subject filter. */
  misc?: boolean;
  /** Comma-separated feature_ids, e.g. "3,34". */
  featureIds?: string;
  search?: string;
}

export interface WallPageResult {
  items: FacultyItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: WallCounts;
}

/** GET /getActivityWall — one page of the student's activity wall. */
export const fetchActivityWall = async (p: WallParams): Promise<WallPageResult> => {
  const res = await wall.get<Envelope<RawWallData>>('/getActivityWall', {
    params: {
      phase: p.phase,
      page: p.page,
      page_size: p.pageSize ?? 20,
      semester_id: p.semesterId,
      college_subject_mapping_id: p.courseId,
      misc: p.misc ? 1 : undefined,
      feature_ids: p.featureIds,
      search_text: p.search ? p.search : undefined,
    },
  });
  const d = res.data;
  return {
    items: (d.activities ?? []).map(map),
    total: d.total ?? 0,
    page: d.page ?? p.page,
    pageSize: d.page_size ?? p.pageSize ?? 20,
    counts: mapCounts(d.counts),
  };
};

/** POST /markSeenResults — call when the student taps "View Result". */
export const markSeenResults = (activityId: number, featureId: number): Promise<unknown> =>
  wall.post('/markSeenResults', { activity_id: activityId, feature_id: featureId });

/**
 * POST college/markNotificationRead — mark a feature-26 announcement as read.
 * On the MAIN backend (default `api` host, not the wall gateway), multipart/form-data with a single
 * `notification_id` field (= the announcement's activity_id). `@core/api` drops its default JSON
 * Content-Type for a FormData body so RN sets the multipart boundary (see client.ts request interceptor).
 */
export const markNotificationRead = (notificationId: number): Promise<unknown> => {
  const fd = new FormData();
  fd.append('notification_id', String(notificationId));
  return api.post('college/markNotificationRead', fd);
};

export interface FeatureOpt {
  id: number;
  name: string;
}

/** GET /getFeaturesList — the activity types for the Type filter (id + label). */
export const fetchFeatures = (): Promise<FeatureOpt[]> =>
  wall
    .get<Envelope<{ feature_id: number; display_name: string }[]>>('/getFeaturesList')
    .then((res) => (res.data ?? []).map((f) => ({ id: f.feature_id, name: f.display_name })));

// NOTE: current semester now comes from the auth session (selectAuthProfile.semester), which is
// already populated from getProfile at login — the wall no longer calls getProfile itself.
