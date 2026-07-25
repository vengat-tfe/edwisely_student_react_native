// PUBLIC BARREL — the ONLY entry point other modules/app/store may import. Never
// import this module's internal files from outside (ESLint-enforced). No slice: the
// module has no app-wide client state (all UI state is local to the screens).
import { defineModule } from '@core/module';

import { DiscussionsNavigator } from './routes';

const discussionsModule = defineModule({
  id: 'discussions',
  navEntry: { name: 'discussions', navigator: DiscussionsNavigator, protected: true },
});

export default discussionsModule;

// Public types other layers are allowed to use (the root navigator's param list).
export type { DiscussionsStackParamList } from './types';
