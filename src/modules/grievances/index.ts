// PUBLIC BARREL for the grievances module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { GrievancesNavigator } from './routes';

const grievancesModule = defineModule({
  id: 'grievances',
  navEntry: { name: 'grievances', navigator: GrievancesNavigator, protected: true }, // requires login
  // No slice: server state is TanStack Query, and the form/sheet state is screen-local.
});

export default grievancesModule;

export type { GrievancesStackParamList } from './types';

// Used by the Help Center home: the "college grievance" banner (gated per college).
export { GrievanceHelpEntry } from './components/HelpEntry';

// Mounted once in the authenticated shell (RootNavigator) for live grievance updates.
export { GrievanceLiveBridge } from './components/GrievanceLiveBridge';
