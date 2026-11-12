// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
import { defineModule } from '@core/module';

import { PlaygroundNavigator } from './routes';
import { playgroundReducer } from './store/slice';

const playgroundModule = defineModule({
  id: 'playground',
  navEntry: {
    name: 'playground',
    navigator: PlaygroundNavigator,
    protected: true, // requires an authenticated session
  },
  slice: { name: 'playground', reducer: playgroundReducer },
});

export default playgroundModule;

// Public types/selectors other layers are allowed to use:
export type { PlaygroundStackParamList } from './types';
export { selectPlaygroundState } from './store/slice';
