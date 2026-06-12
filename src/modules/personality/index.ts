// PUBLIC BARREL for the personality module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { PersonalityNavigator } from './routes';

const personalityModule = defineModule({
  id: 'personality',
  navEntry: { name: 'personality', navigator: PersonalityNavigator, protected: true },
});

export default personalityModule;

export type { PersonalityStackParamList } from './types';
