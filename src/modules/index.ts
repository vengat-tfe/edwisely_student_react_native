/**
 * MASTER MODULE REGISTRY — the ONE place a new module is registered.
 * Both @app (navigation) and @store (reducers) read from this list and then
 * filter by the active flavor's enabledModules. CODEOWNERS-protected.
 *
 * To add a module: `npm run module <name>` scaffolds it, then add two lines here.
 */
import type { ModuleDefinition } from '@core/module';

import activitywallModule from '@modules/activitywall';
import aroundModule from '@modules/around';
import assessmentsModule from '@modules/assessments';
import codingAssessmentModule from '@modules/coding-assessment';
import attendanceModule from '@modules/attendance';
import assignmentModule from '@modules/assignment';
import authModule from '@modules/auth';
import caseStudyModule from '@modules/casestudy';
import catchupModule from '@modules/catchup';
import challengesModule from '@modules/challenges';
import courseModule from '@modules/course';
import courseRegistrationModule from '@modules/course-registration';
import dashboardModule from '@modules/dashboard';
import discussionsModule from '@modules/discussions';
import gocodeModule from '@modules/gocode';
import liveClassModule from '@modules/live-class';
import liveInteractiveTeachingModule from '@modules/live-interactive-teaching';
import helpModule from '@modules/help';
import mentoringModule from '@modules/mentoring';
import outcomesModule from '@modules/outcomes';
import personalityModule from '@modules/personality';
import plannerModule from '@modules/planner';
import playgroundModule from '@modules/playground';
import practiceTestsModule from '@modules/practice-tests';
import profileModule from '@modules/profile';
import projectsModule from '@modules/projects';
import sampleModule from '@modules/sample';
import stuCuriosityAssessmentModule from '@modules/stu-curiosity-assessment';
import subjectiveModule from '@modules/subjective';
import timetableModule from '@modules/timetable';

// `sample` stays registered as the CRUD reference but is NOT shipped (not in any
// brand's enabledModules). auth + dashboard + casestudy + subjective + challenges
// + projects + personality are the live modules; more get added here as built.
export const ALL_MODULES: ModuleDefinition[] = [
  authModule,
  dashboardModule,
  caseStudyModule,
  subjectiveModule,
  challengesModule,
  projectsModule,
  personalityModule,
  profileModule,
  attendanceModule,
  courseModule,
  courseRegistrationModule,
  gocodeModule,
  playgroundModule,
  catchupModule,
  outcomesModule,
  assignmentModule,
  plannerModule,
  timetableModule,
  aroundModule,
  assessmentsModule,
  codingAssessmentModule,
  activitywallModule,
  liveInteractiveTeachingModule,
  liveClassModule,
  helpModule,
  practiceTestsModule,
  mentoringModule,
  discussionsModule,
  stuCuriosityAssessmentModule,
  sampleModule,
];
