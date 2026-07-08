// PUBLIC BARREL for the assessments module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { AssessmentsNavigator } from './routes';

const assessmentsModule = defineModule({
  id: 'assessments',
  navEntry: { name: 'assessments', navigator: AssessmentsNavigator, protected: true },
});

export default assessmentsModule;

export type { AssessmentsStackParamList } from './types';

// Rich question/option/solution renderer (HTML + LaTeX) — shared with other
// question-rendering modules (practice-tests) via this barrel, per CONVENTIONS.
export { ImageViewer, isRichContent, RichText } from './RichContent';
