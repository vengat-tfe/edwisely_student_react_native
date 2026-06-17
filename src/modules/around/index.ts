// PUBLIC BARREL for the around module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { AroundNavigator } from './routes';

const aroundModule = defineModule({
  id: 'around',
  navEntry: { name: 'around', navigator: AroundNavigator, protected: true },
});

export default aroundModule;

export type { AroundStackParamList } from './types';
