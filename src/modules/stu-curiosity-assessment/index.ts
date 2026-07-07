// PUBLIC BARREL for the stu-curiosity-assessment module. Other layers import
// ONLY from here (ESLint-enforced) — never reach into this module's internals.
import { defineModule } from '@core/module';

import { StuCuriosityAssessmentNavigator } from './routes';

const stuCuriosityAssessmentModule = defineModule({
  id: 'stu-curiosity-assessment',
  navEntry: {
    name: 'stu-curiosity-assessment',
    navigator: StuCuriosityAssessmentNavigator,
    protected: true, // requires an authenticated session
  },
  // No local UI state to persist across screens — the finished attempt travels
  // via route params (Submitted/Results), so there's no client-state slice.
});

export default stuCuriosityAssessmentModule;

export type {
  CuriosityAssessmentDetail,
  CuriosityAssessmentSummary,
  CuriosityQuestionResult,
  CuriosityResults,
  StuCuriosityAssessmentStackParamList,
} from './types';
