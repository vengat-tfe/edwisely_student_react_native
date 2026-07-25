// PUBLIC BARREL for the subjective-assessment module. Import ONLY from here.
import { defineModule } from '@core/module';

import { SubjectiveNavigator } from './routes';

const subjectiveModule = defineModule({
  id: 'subjective',
  // gestureEnabled:false at the ROOT: the activity wall opens a test via
  // navigate('subjective', { screen: 'Subjective' }), so the inner subjective stack has nothing
  // beneath the test — the iOS edge swipe pops the whole `subjective` root route (revealing the
  // wall). Blocking it here stops that. (The inner Subjective screen is also gesture-locked in
  // routes.tsx for the case where a list screen IS beneath it.) All sub-screens have Back buttons.
  navEntry: {
    name: 'subjective',
    navigator: SubjectiveNavigator,
    protected: true,
    options: { gestureEnabled: false },
  },
});

export default subjectiveModule;

export type { SubjectiveStackParamList } from './types';
