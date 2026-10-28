// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
import { defineModule } from '@core/module';

import { MentoringNavigator } from './routes';

const mentoringModule = defineModule({
  id: 'mentoring',
  navEntry: { name: 'mentoring', navigator: MentoringNavigator, protected: true }, // requires login
  // No slice: this feature has no cross-screen client state (tab/sheet state is screen-local).
});

export default mentoringModule;

// Public types other layers are allowed to use:
export type { MentoringStackParamList, MentoringCalendarEvent } from './types';

// Used by the Timetable module to merge mentor meetings into its weekly view.
export { useMentoringCalendarEvents } from './hooks/useMentoring';
