// PUBLIC BARREL for the profile module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ProfileNavigator } from './routes';

const profileModule = defineModule({
  id: 'profile',
  navEntry: { name: 'profile', navigator: ProfileNavigator, protected: true },
});

export default profileModule;

export type { ProfileStackParamList } from './types';
