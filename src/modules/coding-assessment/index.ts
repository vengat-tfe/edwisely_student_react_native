// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
import { defineModule } from '@core/module';

import { CodingAssessmentNavigator } from './routes';
import { codingAssessmentReducer } from './store/slice';

const codingAssessmentModule = defineModule({
  id: 'coding-assessment',
  navEntry: { name: 'coding-assessment', navigator: CodingAssessmentNavigator, protected: true },
  slice: { name: 'codingAssessment', reducer: codingAssessmentReducer },
});

export default codingAssessmentModule;

export type { CodingAssessmentStackParamList, CodingTestItem } from './types';
export { selectCodingAssessmentState } from './store/slice';
