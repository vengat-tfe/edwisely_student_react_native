// registry.ts — the catalogue the Help surface reads from. Add a guide here and
// it appears in the index (data/help.ts) and is resolvable by key. Keys match the
// shared feature-guides pack 1:1 so deep-links stay consistent across platforms.
import type { GuideDoc } from './types';
import { studentAttendanceGuide } from './content/studentAttendance';
import { studentCaseStudyGuide } from './content/studentCaseStudy';
import { studentCatchupTracksGuide } from './content/studentCatchupTracks';
import { studentChallengesGuide } from './content/studentChallenges';
import { studentCoursePageGuide } from './content/studentCoursePage';
import { studentHomeGuide } from './content/studentHome';
import { studentMentoringGuide } from './content/studentMentoring';
import { studentMyCoursesGuide } from './content/studentMyCourses';
import { studentMyPlannerGuide } from './content/studentMyPlanner';
import { studentPersonalityGuide } from './content/studentPersonality';
import { studentProctoredAssessmentsGuide } from './content/studentProctoredAssessments';
import { studentProfileGuide } from './content/studentProfile';
import { studentProjectsGuide } from './content/studentProjects';
import { studentQuizzesTestsGuide } from './content/studentQuizzesTests';
import { studentRemedialOutcomesGuide } from './content/studentRemedialOutcomes';

export type GuideKey =
  | 'student-home'
  | 'my-planner'
  | 'student-my-courses'
  | 'student-course-page'
  | 'student-quizzes-tests'
  | 'student-proctored-assessments'
  | 'catchup-tracks'
  | 'remedial-outcomes'
  | 'student-challenges'
  | 'student-mentoring'
  | 'student-case-study'
  | 'student-projects'
  | 'student-personality'
  | 'student-attendance'
  | 'student-profile';

export interface GuideEntry {
  key: GuideKey;
  doc: GuideDoc;
}

export const GUIDES: Record<GuideKey, GuideEntry> = {
  'student-home': { key: 'student-home', doc: studentHomeGuide },
  'my-planner': { key: 'my-planner', doc: studentMyPlannerGuide },
  'student-my-courses': { key: 'student-my-courses', doc: studentMyCoursesGuide },
  'student-course-page': { key: 'student-course-page', doc: studentCoursePageGuide },
  'student-quizzes-tests': { key: 'student-quizzes-tests', doc: studentQuizzesTestsGuide },
  'student-proctored-assessments': {
    key: 'student-proctored-assessments',
    doc: studentProctoredAssessmentsGuide,
  },
  'catchup-tracks': { key: 'catchup-tracks', doc: studentCatchupTracksGuide },
  'remedial-outcomes': { key: 'remedial-outcomes', doc: studentRemedialOutcomesGuide },
  'student-challenges': { key: 'student-challenges', doc: studentChallengesGuide },
  'student-mentoring': { key: 'student-mentoring', doc: studentMentoringGuide },
  'student-case-study': { key: 'student-case-study', doc: studentCaseStudyGuide },
  'student-projects': { key: 'student-projects', doc: studentProjectsGuide },
  'student-personality': { key: 'student-personality', doc: studentPersonalityGuide },
  'student-attendance': { key: 'student-attendance', doc: studentAttendanceGuide },
  'student-profile': { key: 'student-profile', doc: studentProfileGuide },
};

/** Stable, render-ready list for the Help index. */
export const GUIDE_LIST: GuideEntry[] = Object.values(GUIDES);

export function getGuide(key: GuideKey): GuideEntry {
  return GUIDES[key];
}
