// Student Course Page endpoints. These live on a SEPARATE Lambda host (not the
// default @core/api base), so we bind a scoped, env-aware client with apiFor — the stage
// (test/prod) comes from environments.ts (env.environment.appEnvironment). Same axios instance,
// so the Bearer token + global error handling still apply. Do NOT add this host to environments.ts.
//
// Base: https://gz2jn716ig.execute-api.ap-south-1.amazonaws.com/{env}  (test | prod)
// Spec: FRONTEND_HANDOFF.md.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  ApiCourseListItem,
  ApiEnvelope,
  CourseAnalytics,
  CourseListItem,
  CourseOverview,
  PPTDeck,
  PracticeTestsInfo,
  StudyContent,
  SubjectRef,
  TrackCardInput,
  UnitStudyContent,
} from '../types';

const LAMBDA = 'https://gz2jn716ig.execute-api.ap-south-1.amazonaws.com';
const coursePage = apiFor(`${LAMBDA}/${env.environment.appEnvironment}`);

// Dashboard-v2 lambda — hosts GET /getCourses (the "my subjects" list the whole page
// hangs off). Same host is bound in dashboard/activitywall; each module keeps its own
// scoped client per CONVENTIONS (no cross-module service imports for a one-liner).
const DASH = 'https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com';
const dashApi = apiFor(`${DASH}/${env.environment.appEnvironment}`);

// Concept-summary audio lambda (deck "Listen"). Separate gateway from the course page.
const AUDIO = 'https://7d22tqyvtf.execute-api.ap-south-1.amazonaws.com';
const audioApi = apiFor(`${AUDIO}/${env.environment.appEnvironment}`);

// getCourses `data` arrives as either a bare array or { courses: [...] } — normalize.
const asCourseArray = (
  data: ApiCourseListItem[] | { courses?: ApiCourseListItem[] } | null | undefined,
): ApiCourseListItem[] => (Array.isArray(data) ? data : (data?.courses ?? []));

const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

const mapCourse = (c: ApiCourseListItem): CourseListItem => {
  const accts = c.college_account_details ?? [];
  const accountIds = [
    ...new Set(
      accts.map((a) => a?.college_account_id).filter((id): id is number => typeof id === 'number'),
    ),
  ];
  const facultyNames = [
    ...new Set(accts.map((a) => a?.faculty_name?.trim()).filter((n): n is string => Boolean(n))),
  ];
  return {
    csmId: c.college_subject_mapping_id,
    sectionId: c.section_id,
    sectionName: c.section_name?.trim() || null,
    semesterId: typeof c.semester_id === 'number' ? c.semester_id : null,
    elective: c.elective === 1,
    name: (c.subject_name ?? 'Course').trim(),
    code: c.subject_code?.trim() || null, // ⚠️ null in live data — never substitute csmId
    unitsCount: num(c.units_count),
    topicsCount: num(c.topics_count),
    accountIds,
    faculty: facultyNames.length ? facultyNames.join(', ') : null,
    completionPct: Math.round(num(c.stats?.course_completion_percentage)),
    participation: Math.round(num(c.stats?.participation)),
    performance: Math.round(num(c.stats?.performance)),
  };
};

// college_account_id takes EVERY faculty on the subject, comma-joined — the same shape web sends.
// With only the first id, the backend still returns subject-level materials but silently drops
// the unit-level ones uploaded by any other faculty.
const subjectParams = ({
  csmId,
  sectionId,
  accountIds,
}: SubjectRef): Record<string, number | string> => ({
  college_subject_mapping_id: csmId,
  section_id: sectionId,
  ...(accountIds.length ? { college_account_id: accountIds.join(',') } : {}),
});

export const courseApi = {
  // GET /getCourses (dashboard lambda) → the student's subjects with the id triple every
  // other endpoint needs. `semesterId` omitted → backend uses the current semester.
  getCourses: (semesterId?: number): Promise<CourseListItem[]> =>
    dashApi
      .get<ApiEnvelope<ApiCourseListItem[] | { courses?: ApiCourseListItem[] }>>('/getCourses', {
        params: semesterId != null ? { semester_id: String(semesterId) } : {},
      })
      .then((res) => asCourseArray(res.data).map(mapCourse)),

  // GET /getCourseOverview → syllabus tree, where-you-left, faculty, outcomes, stats.
  getOverview: (ref: SubjectRef): Promise<CourseOverview> =>
    coursePage
      .get<ApiEnvelope<CourseOverview>>('/getCourseOverview', { params: subjectParams(ref) })
      .then((res) => res.data),

  // GET /getUnitStudyContent → one unit's syllabuses → topics (decks) → HTML cards.
  getUnitStudyContent: (csmId: number, unitId: number): Promise<UnitStudyContent> =>
    coursePage
      .get<ApiEnvelope<UnitStudyContent>>('/getUnitStudyContent', {
        params: { college_subject_mapping_id: csmId, unit_id: unitId },
      })
      .then((res) => res.data),

  // GET /getStudyContentV2 → units + materials (incl. shared PPT decks) + course-level
  // simulations. A superset of V1 with the same params; web sends the same
  // college_account_id list, so the multi-faculty unit materials keep working.
  getStudyContent: (ref: SubjectRef): Promise<StudyContent> =>
    coursePage
      .get<ApiEnvelope<StudyContent>>('/getStudyContentV2', { params: subjectParams(ref) })
      .then((res) => res.data),

  // GET /getPPTDeck → one shared deck's slides. Access is re-checked server-side on every
  // call (404 "Presentation not found." when it isn't shared with this student).
  getPPTDeck: (deckId: number, sectionId?: number): Promise<PPTDeck> =>
    coursePage
      .get<ApiEnvelope<PPTDeck>>('/getPPTDeck', {
        params: sectionId ? { deck_id: deckId, section_id: sectionId } : { deck_id: deckId },
      })
      .then((res) => res.data),

  // GET /getPracticeTestsInfo → in-progress / completed practice tests (csm only).
  getPracticeTests: (ref: SubjectRef): Promise<PracticeTestsInfo> =>
    coursePage
      .get<ApiEnvelope<PracticeTestsInfo>>('/getPracticeTestsInfo', {
        params: { college_subject_mapping_id: ref.csmId },
      })
      .then((res) => res.data),

  // GET /getCourseAnalytics → the ENTIRE Analytics tab in one read-only payload
  // (kpi / ai_summary / performance / attendance / topics / units / practice trend /
  // time spent / leaderboard / swoc). section_id scopes the leaderboard.
  getCourseAnalytics: (ref: SubjectRef): Promise<CourseAnalytics> =>
    coursePage
      .get<ApiEnvelope<CourseAnalytics>>('/getCourseAnalytics', {
        params: { college_subject_mapping_id: ref.csmId, section_id: ref.sectionId },
      })
      .then((res) => res.data),

  // POST /trackCardProgress → records time on a card (feeds where_u_left). Fire-and-forget.
  trackCardProgress: (input: TrackCardInput): Promise<unknown> =>
    coursePage.post<ApiEnvelope<unknown>>('/trackCardProgress', input).then((res) => res.data),

  // POST /concept_summary/generateConceptSummaryAudio (audio lambda) → mp3 url for a
  // card's summary in the chosen language. tcs_id = the card's `id`.
  generateConceptSummaryAudio: (
    tcsId: number,
    language: string,
    forceRegenerate = false,
  ): Promise<string | null> =>
    audioApi
      .post<ApiEnvelope<{ audio_url?: string | null; url?: string | null }>>(
        '/concept_summary/generateConceptSummaryAudio',
        {
          tcs_id: tcsId,
          force_regenerate: forceRegenerate,
          language,
        },
      )
      .then((res) => res.data?.audio_url ?? res.data?.url ?? null),
};
