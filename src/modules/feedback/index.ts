// PUBLIC BARREL for the feedback module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { FeedbackNavigator } from './routes';

const feedbackModule = defineModule({
  id: 'feedback',
  navEntry: { name: 'feedback', navigator: FeedbackNavigator, protected: true },
});

export default feedbackModule;

export type { FeedbackStackParamList } from './types';
