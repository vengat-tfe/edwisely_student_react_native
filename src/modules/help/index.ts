// PUBLIC BARREL for the help module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { HelpNavigator } from './routes';

const helpModule = defineModule({
  id: 'help',
  navEntry: { name: 'help', navigator: HelpNavigator, protected: true }, // requires login
});

export default helpModule;

export type { HelpStackParamList } from './types';
