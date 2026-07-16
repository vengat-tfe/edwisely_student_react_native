// PUBLIC BARREL for the outcomes module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { OutcomesNavigator } from './routes';

const outcomesModule = defineModule({
  id: 'outcomes',
  navEntry: { name: 'outcomes', navigator: OutcomesNavigator, protected: true }, // requires login
});

export default outcomesModule;

export type { OutcomesStackParamList } from './types';
