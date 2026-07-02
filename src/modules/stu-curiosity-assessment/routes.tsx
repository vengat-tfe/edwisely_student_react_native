// The module owns its routes. Full-bleed flow (no native header — each screen
// draws its own), same pattern as src/modules/subjective/routes.tsx.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AssessmentScreen } from './screens/AssessmentScreen';
import { IntroScreen } from './screens/IntroScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { StuCuriosityAssessmentListScreen } from './screens/StuCuriosityAssessmentListScreen';
import { SubmittedScreen } from './screens/SubmittedScreen';
import { T } from './theme';
import type { StuCuriosityAssessmentStackParamList } from './types';

const Stack = createNativeStackNavigator<StuCuriosityAssessmentStackParamList>();

export const StuCuriosityAssessmentNavigator = (): JSX.Element => (
  <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: T.bg } }}>
    <Stack.Screen name="StuCuriosityAssessmentList" component={StuCuriosityAssessmentListScreen} />
    <Stack.Screen name="Intro" component={IntroScreen} />
    <Stack.Screen name="Assessment" component={AssessmentScreen} />
    <Stack.Screen name="Submitted" component={SubmittedScreen} />
    <Stack.Screen name="Results" component={ResultsScreen} />
  </Stack.Navigator>
);
