// PUBLIC BARREL for the catchup module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { CatchupNavigator } from './routes';

const catchupModule = defineModule({
  id: 'catchup',
  navEntry: { name: 'catchup', navigator: CatchupNavigator, protected: true }, // requires login
});

export default catchupModule;

export type { CatchupStackParamList } from './types';

// Public API — the course module's Overview ("Start a catch-up", slipping/spotlight
// actions) builds a remediation track and opens the runner, exactly like CatchupScreen.
export { catchupApi } from './services/catchupApi';
export { catchupKeys } from './hooks/useCatchup';
export type { BuildTrackBody, TopicRef, TrackRunner } from './apiTypes';
