// PUBLIC BARREL for the live-interactive-teaching module. Other layers import
// ONLY from here.
import { defineModule } from '@core/module';

import { LiveInteractiveTeachingNavigator } from './routes';

const liveInteractiveTeachingModule = defineModule({
  id: 'live-interactive-teaching',
  navEntry: {
    name: 'live-interactive-teaching',
    navigator: LiveInteractiveTeachingNavigator,
    protected: true,
  },
});

export default liveInteractiveTeachingModule;

export type { LiveInteractiveTeachingStackParamList } from './types';
export { QrScanner } from './QrScanner';
