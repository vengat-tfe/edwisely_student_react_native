// PUBLIC BARREL for the gocode module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { GoCodeNavigator } from './routes';
import { gocodeReducer } from './store/slice';

const gocodeModule = defineModule({
  id: 'gocode',
  navEntry: { name: 'gocode', navigator: GoCodeNavigator, protected: true }, // requires login
  slice: { name: 'gocode', reducer: gocodeReducer },
});

export default gocodeModule;

export type { GoCodeStackParamList } from './types';
