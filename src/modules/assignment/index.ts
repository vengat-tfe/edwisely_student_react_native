// PUBLIC BARREL for the assignment module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { AssignmentNavigator } from './routes';

const assignmentModule = defineModule({
  id: 'assignment',
  navEntry: { name: 'assignment', navigator: AssignmentNavigator, protected: true },
});

export default assignmentModule;

export type { AssignmentStackParamList } from './types';
