// PUBLIC BARREL for the Activity Wall module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ActivitywallNavigator } from './routes';

const activitywallModule = defineModule({
  id: 'activitywall',
  navEntry: { name: 'activitywall', navigator: ActivitywallNavigator, protected: true },
});

export default activitywallModule;

export type { ActivitywallStackParamList } from './types';
