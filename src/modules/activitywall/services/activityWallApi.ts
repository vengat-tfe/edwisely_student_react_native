// Student Activity Wall API. Scoped to its own API-Gateway via apiFor() — token
// injection + the in-body-status error handling come for free from @core/api
// (response envelope is { status, message, data }). All API→view-model mapping
// lives in ONE place (`map`), so any backend shape drift is a one-function fix.
import { apiFor } from '@core/api';

import type { ActivityStatus, ButtonPhase, FacultyItem } from '../types';

// student_base from the "Edwisely — v2 Dashboard APIs" Postman collection.
const wall = apiFor('https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/test');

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
  // Phase model (split): activity lifecycle · student progress · the CTA to show. Legacy single
  // `phase`/`phase_label` kept optional for the backend transition window.
  activity_phase?: string;
  activity_phase_label?: string;
  student_phase?: string | null;
  student_phase_label?: string | null;
  button_phase?: ButtonPhase | null;
  button_phase_label?: string | null;
  phase?: string;
  phase_label?: string;
  attempted?: boolean;
  submitted?: boolean;
  graded?: boolean;
  results_released?: boolean;
  faculty_name?: string | null;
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

// button_phase → the internal short CTA the legacy code used (kept only for the LEGACY fallback
// path below; the new path shows the backend's own button_phase_label).
const BTN_FALLBACK: Record<ButtonPhase, string> = {
  start_test: 'Start Test',
  resume_test: 'Resume Test',
  view_results: 'View Results',
};

/**
 * LEGACY CTA resolver — only used when the backend hasn't sent the split phase fields yet.
 * Returns the old single-string action; `deriveButtonPhase` maps it to the new enum for routing.
 */
const legacyActionFor = (a: RawActivity): string => {
  switch (a.phase) {
    case 'ongoing':
      if (a.submitted) return 'Submitted';
      return a.attempted ? 'Resume' : 'Start';
    case 'upcoming':
      return 'Upcoming';
    case 'pending_review':
      return 'Submitted';
    case 'graded':
      return a.results_released ? 'View Result' : 'Submitted';
    case 'completed':
      if (a.attempted) return a.results_released ? 'View Result' : 'Submitted';
      return 'Missed';
    default:
      return 'Open';
  }
};
const legacyButtonPhase = (action: string): ButtonPhase | null =>
  action === 'Start'
    ? 'start_test'
    : action === 'Resume'
      ? 'resume_test'
      : action === 'View Result'
        ? 'view_results'
        : null;

const map = (a: RawActivity): FacultyItem => {
  // Prefer the split phase fields; fall back to the legacy single `phase` during the transition.
  const hasSplit = a.activity_phase != null || a.button_phase !== undefined;
  const status = (a.activity_phase ?? a.phase ?? 'completed') as ActivityStatus;
  // Pill = the ACTIVITY lifecycle label; button = the STUDENT CTA / state label.
  const activityLabel = a.activity_phase_label ?? a.phase_label ?? '';
  const buttonPhase: ButtonPhase | null = hasSplit
    ? (a.button_phase ?? null)
    : legacyButtonPhase(legacyActionFor(a));
  const action = hasSplit
    ? buttonPhase
      ? (a.button_phase_label ?? BTN_FALLBACK[buttonPhase])
      : // Non-actionable: for an upcoming activity the lifecycle ("Upcoming") reads better than
        // the student state ("Not Attempted"); otherwise the student state is the useful info.
        status === 'upcoming'
        ? activityLabel
        : (a.student_phase_label ?? activityLabel)
    : legacyActionFor(a);
  return {
    id: String(a.activity_id),
    activityId: a.activity_id,
    featureId: a.feature_id,
    type: a.display_name ?? 'Activity',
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
    phaseLabel: activityLabel,
    attempted: !!a.attempted,
    submitted: !!a.submitted,
    graded: !!a.graded,
    resultsReleased: !!a.results_released,
    score: a.score ?? null,
    scorePercentage: a.score_percentage ?? null,
    marks: a.marks ?? null,
    buttonPhase,
    action,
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
