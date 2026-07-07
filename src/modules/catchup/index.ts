// PUBLIC BARREL for the catchup module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { CatchupNavigator } from './routes';

const catchupModule = defineModule({
  id: 'catchup',
  navEntry: { name: 'catchup', navigator: CatchupNavigator, protected: true }, // requires login
});

export default catchupModule;

export type { CatchupStackParamList } from './types';
