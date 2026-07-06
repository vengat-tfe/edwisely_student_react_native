// PUBLIC BARREL for the planner module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { PlannerNavigator } from './routes';

const plannerModule = defineModule({
  id: 'planner',
  navEntry: { name: 'planner', navigator: PlannerNavigator, protected: true },
});

export default plannerModule;

// Public API — the planner's task-status endpoint (/my-planner/postTask) is reused by
// the dashboard Home to check/uncheck its "Today's to-do" tasks against the same backend.
export { plannerApi } from './services/plannerApi';

export type { PlannerStackParamList, BucketHint } from './types';
