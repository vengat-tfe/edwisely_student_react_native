import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AdaptiveExamScreen } from './screens/AdaptiveExamScreen';
import { AdaptiveResultsScreen } from './screens/AdaptiveResultsScreen';
import { InboxScreen } from './screens/InboxScreen';
import { IntroScreen } from './screens/IntroScreen';
import { ObjectiveExamScreen } from './screens/ObjectiveExamScreen';
import { ObjectiveResultsScreen } from './screens/ObjectiveResultsScreen';
import { SubmittedScreen } from './screens/SubmittedScreen';
import type { AssessmentsStackParamList } from './types';

const Stack = createNativeStackNavigator<AssessmentsStackParamList>();

export const AssessmentsNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own header/hero).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="AssessmentsHome" component={InboxScreen} />
    <Stack.Screen name="AssessmentsIntro" component={IntroScreen} />
    {/* gestureEnabled:false — a test can't be swiped away (iOS); Android hardware back is
        intercepted in-screen to show the exit-warning sheet. */}
    <Stack.Screen
      name="ObjectiveExam"
      component={ObjectiveExamScreen}
      options={{ gestureEnabled: false }}
    />
    <Stack.Screen name="AdaptiveExam" component={AdaptiveExamScreen} />
    <Stack.Screen name="AssessmentsSubmitted" component={SubmittedScreen} />
    <Stack.Screen name="ObjectiveResults" component={ObjectiveResultsScreen} />
    <Stack.Screen name="AdaptiveResults" component={AdaptiveResultsScreen} />
  </Stack.Navigator>
);
