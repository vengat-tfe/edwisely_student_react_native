// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
// Live Class = feature 28 (Google Meet / Teams / Zoom classes). Not live-interactive-teaching.
import { defineModule } from '@core/module';

import { LiveClassNavigator } from './routes';

const liveClassModule = defineModule({
  id: 'live-class',
  navEntry: { name: 'live-class', navigator: LiveClassNavigator, protected: true }, // requires login
  // No slice: tab / sheet state is screen-local; server state is TanStack Query.
});

export default liveClassModule;

// Public types other layers are allowed to use:
export type { LiveClassStackParamList } from './types';
