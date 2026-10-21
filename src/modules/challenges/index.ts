// PUBLIC BARREL for the challenges module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ChallengesNavigator } from './routes';

const challengesModule = defineModule({
  id: 'challenges',
  navEntry: { name: 'challenges', navigator: ChallengesNavigator, protected: true },
});

export default challengesModule;

export type { ChallengesStackParamList, CodingCardVM } from './types';

// PUBLIC surface for other modules. Cross-module imports are allowed only through this
// barrel (eslint `boundaries/no-private`), so anything another feature needs is listed
// here deliberately. The dashboard's Challenges section renders the coding card.
export { useCodingChallengeCard } from './hooks/useChallenges';
