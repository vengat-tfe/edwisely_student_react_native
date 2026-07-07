// PUBLIC BARREL for the practice-tests module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { PracticeTestsNavigator } from './routes';

const practiceTestsModule = defineModule({
  id: 'practice-tests',
  navEntry: { name: 'practice-tests', navigator: PracticeTestsNavigator, protected: true },
});

export default practiceTestsModule;

export type { PracticeTestsStackParamList } from './types';
