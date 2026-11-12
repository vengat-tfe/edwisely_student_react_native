/**
 * Typed navigation params. Each top-level route is a module mounted as a nested
 * navigator; its own param list comes from the module's routes.tsx. Add one line
 * per module here (route name -> module's ParamList).
 */
import type { NavigatorScreenParams } from '@react-navigation/native';

import type { ActivitywallStackParamList } from '@modules/activitywall';
import type { AttendanceStackParamList } from '@modules/attendance';
import type { AssignmentStackParamList } from '@modules/assignment';
import type { AroundStackParamList } from '@modules/around';
import type { AssessmentsStackParamList } from '@modules/assessments';
import type { CodingAssessmentStackParamList } from '@modules/coding-assessment';
import type { AuthStackParamList } from '@modules/auth';
import type { CaseStudyStackParamList } from '@modules/casestudy';
import type { ChallengesStackParamList } from '@modules/challenges';
import type { CourseStackParamList } from '@modules/course';
import type { DashboardStackParamList } from '@modules/dashboard';
import type { DiscussionsStackParamList } from '@modules/discussions';
import type { LiveClassStackParamList } from '@modules/live-class';
import type { LiveInteractiveTeachingStackParamList } from '@modules/live-interactive-teaching';
import type { PersonalityStackParamList } from '@modules/personality';
import type { PlannerStackParamList } from '@modules/planner';
import type { PracticeTestsStackParamList } from '@modules/practice-tests';
import type { ProfileStackParamList } from '@modules/profile';
import type { ProjectsStackParamList } from '@modules/projects';
import type { SampleStackParamList } from '@modules/sample';
import type { StuCuriosityAssessmentStackParamList } from '@modules/stu-curiosity-assessment';
import type { SubjectiveStackParamList } from '@modules/subjective';
import type { TimetableStackParamList } from '@modules/timetable';
import type { GoCodeStackParamList } from '@modules/gocode';
import type { PlaygroundStackParamList } from '@modules/playground';
import type { HelpStackParamList } from '@modules/help';
import type { MentoringStackParamList } from '@modules/mentoring';

export type RootStackParamList = {
  auth: NavigatorScreenParams<AuthStackParamList>;
  dashboard: NavigatorScreenParams<DashboardStackParamList>;
  casestudy: NavigatorScreenParams<CaseStudyStackParamList>;
  subjective: NavigatorScreenParams<SubjectiveStackParamList>;
  challenges: NavigatorScreenParams<ChallengesStackParamList>;
  course: NavigatorScreenParams<CourseStackParamList>;
  assignment: NavigatorScreenParams<AssignmentStackParamList>;
  projects: NavigatorScreenParams<ProjectsStackParamList>;
  personality: NavigatorScreenParams<PersonalityStackParamList>;
  planner: NavigatorScreenParams<PlannerStackParamList>;
  timetable: NavigatorScreenParams<TimetableStackParamList>;
  around: NavigatorScreenParams<AroundStackParamList>;
  activitywall: NavigatorScreenParams<ActivitywallStackParamList>;
  assessments: NavigatorScreenParams<AssessmentsStackParamList>;
  'live-interactive-teaching': NavigatorScreenParams<LiveInteractiveTeachingStackParamList>;
  'live-class': NavigatorScreenParams<LiveClassStackParamList>;
  'coding-assessment': NavigatorScreenParams<CodingAssessmentStackParamList>;
  'practice-tests': NavigatorScreenParams<PracticeTestsStackParamList>;
  profile: NavigatorScreenParams<ProfileStackParamList>;
  attendance: NavigatorScreenParams<AttendanceStackParamList>;
  gocode: NavigatorScreenParams<GoCodeStackParamList>;
  playground: NavigatorScreenParams<PlaygroundStackParamList>;
  help: NavigatorScreenParams<HelpStackParamList>;
  mentoring: NavigatorScreenParams<MentoringStackParamList>;
  discussions: NavigatorScreenParams<DiscussionsStackParamList>;
  sample: NavigatorScreenParams<SampleStackParamList>;
  'stu-curiosity-assessment': NavigatorScreenParams<StuCuriosityAssessmentStackParamList>;
  // Always-present shared route: generic in-app browser (Terms/Privacy/…).
  WebView: { title?: string; url: string };
};

// Make useNavigation()/useRoute() typed everywhere without explicit generics.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
