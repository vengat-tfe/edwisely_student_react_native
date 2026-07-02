// Student Activity Wall API. Scoped to its own API-Gateway via apiFor() — token
// injection + the in-body-status error handling come for free from @core/api
// (response envelope is { status, message, data }). All API→view-model mapping
// lives in ONE place (`map`), so any backend shape drift is a one-function fix.
import { api, apiFor } from '@core/api';

import type { ActivityStatus, FacultyItem } from '../types';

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

/** Resolve the CTA label from phase + attempt/result flags. */
const actionFor = (a: RawActivity): string => {
  switch (a.phase) {
    case 'ongoing':
      return a.attempted && !a.submitted ? 'Resume' : 'Start';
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

const map = (a: RawActivity): FacultyItem => ({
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
  status: (a.phase as ActivityStatus) ?? 'completed',
  phaseLabel: a.phase_label ?? '',
  attempted: !!a.attempted,
  submitted: !!a.submitted,
  graded: !!a.graded,
  resultsReleased: !!a.results_released,
  action: actionFor(a),
});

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

/**
 * The student's CURRENT semester number, from getProfile (`student_profile.
 * semester_id`). The dropdown is then Semester 1…current, defaulting to current.
 * On the DEFAULT host (not the wall gateway); response is flat (no { data }).
 */
export const fetchCurrentSemester = (): Promise<number> =>
  api
    .get<{ student_profile?: { semester_id?: number } }>('/user/v3/getProfile')
    .then((res) => Number(res.student_profile?.semester_id) || 0);
