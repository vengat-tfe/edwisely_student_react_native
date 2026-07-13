// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
import { defineModule } from '@core/module';

import { VideoassessmentNavigator } from './routes';
import { videoassessmentReducer } from './store/slice';

const videoassessmentModule = defineModule({
  id: 'videoassessment',
  navEntry: { name: 'videoassessment', navigator: VideoassessmentNavigator, protected: true }, // requires login
  slice: { name: 'videoassessment', reducer: videoassessmentReducer },
});

export default videoassessmentModule;

export type { VideoassessmentStackParamList, Assessment, Question } from './types';
export { selectVideoassessmentState } from './store/slice';
