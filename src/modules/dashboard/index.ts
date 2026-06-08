// PUBLIC BARREL for the dashboard module.
import { defineModule } from '@core/module';

import { DashboardNavigator } from './routes';

const dashboardModule = defineModule({
  id: 'dashboard',
  navEntry: { name: 'dashboard', navigator: DashboardNavigator, protected: true },
  // No slice: the dashboard reads the auth session (profile) — no client state of its own.
});

export default dashboardModule;

export type { DashboardStackParamList } from './types';
