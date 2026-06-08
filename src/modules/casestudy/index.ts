// PUBLIC BARREL for the case-study module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { CaseStudyNavigator } from './routes';

const caseStudyModule = defineModule({
  id: 'casestudy',
  navEntry: { name: 'casestudy', navigator: CaseStudyNavigator, protected: true },
});

export default caseStudyModule;

export type { CaseStudyStackParamList } from './types';
