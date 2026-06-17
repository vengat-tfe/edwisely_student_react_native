// PUBLIC BARREL for the planner module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { PlannerNavigator } from './routes';

const plannerModule = defineModule({
  id: 'planner',
  navEntry: { name: 'planner', navigator: PlannerNavigator, protected: true },
});

export default plannerModule;

export type { PlannerStackParamList } from './types';
