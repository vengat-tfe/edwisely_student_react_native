// PUBLIC BARREL for the challenges module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ChallengesNavigator } from './routes';

const challengesModule = defineModule({
  id: 'challenges',
  navEntry: { name: 'challenges', navigator: ChallengesNavigator, protected: true },
});

export default challengesModule;

export type { ChallengesStackParamList } from './types';
