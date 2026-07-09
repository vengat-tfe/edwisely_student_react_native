// PUBLIC BARREL for the live-survey module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { LiveSurveyNavigator } from './routes';

const liveSurveyModule = defineModule({
  id: 'live-survey',
  navEntry: { name: 'live-survey', navigator: LiveSurveyNavigator, protected: true },
});

export default liveSurveyModule;

export type { LiveSurveyStackParamList } from './types';
