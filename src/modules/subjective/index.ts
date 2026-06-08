// PUBLIC BARREL for the subjective-assessment module. Import ONLY from here.
import { defineModule } from '@core/module';

import { SubjectiveNavigator } from './routes';

const subjectiveModule = defineModule({
  id: 'subjective',
  navEntry: { name: 'subjective', navigator: SubjectiveNavigator, protected: true },
});

export default subjectiveModule;

export type { SubjectiveStackParamList } from './types';
