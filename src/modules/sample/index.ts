// PUBLIC BARREL for the sample module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { SampleNavigator } from './routes';
import { sampleReducer } from './store/slice';

const sampleModule = defineModule({
  id: 'sample',
  navEntry: { name: 'sample', navigator: SampleNavigator, protected: true }, // requires login
  slice: { name: 'sample', reducer: sampleReducer },
});

export default sampleModule;

export type { SampleStackParamList, SampleItem } from './types';
export { selectLastViewedSample } from './store/slice';
