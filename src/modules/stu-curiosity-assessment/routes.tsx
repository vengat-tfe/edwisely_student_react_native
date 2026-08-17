// The module owns its routes. Full-bleed flow (no native header — each screen
// draws its own), same pattern as src/modules/subjective/routes.tsx.
// No inbox/list screen — the student always enters at `Intro`, navigated in
// directly from Activity Wall (feature_id 44) with a real assessment id.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AssessmentScreen } from './screens/AssessmentScreen';
import { IntroScreen } from './screens/IntroScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { SubmittedScreen } from './screens/SubmittedScreen';
import { T } from './theme';
import type { StuCuriosityAssessmentStackParamList } from './types';

const Stack = createNativeStackNavigator<StuCuriosityAssessmentStackParamList>();

export const StuCuriosityAssessmentNavigator = (): JSX.Element => (
  <Stack.Navigator
    initialRouteName="Intro"
    screenOptions={{
      headerShown: false,
      gestureEnabled: false,
      contentStyle: { backgroundColor: T.bg },
    }}
  >
    <Stack.Screen name="Intro" component={IntroScreen} />
    <Stack.Screen name="Assessment" component={AssessmentScreen} />
    <Stack.Screen name="Submitted" component={SubmittedScreen} />
    <Stack.Screen name="Results" component={ResultsScreen} />
  </Stack.Navigator>
);
