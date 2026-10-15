import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { FeedbackLaunchScreen } from './screens/FeedbackLaunchScreen';
import { FeedbackListScreen } from './screens/FeedbackListScreen';
import { FeedbackResponseScreen } from './screens/FeedbackResponseScreen';
import { FeedbackSemHubScreen } from './screens/FeedbackSemHubScreen';
import type { FeedbackStackParamList } from './types';

const Stack = createNativeStackNavigator<FeedbackStackParamList>();

export const FeedbackNavigator = (): JSX.Element => (
  // List → Semester hub → Response as a native stack (same platform animation as the
  // Dashboard → Feedback transition). No native header — each screen draws its own. The
  // edge-swipe is off so leaving an edit always goes through the screen's own Cancel step.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="FeedbackList" component={FeedbackListScreen} />
    <Stack.Screen name="FeedbackLaunch" component={FeedbackLaunchScreen} />
    <Stack.Screen name="FeedbackSemHub" component={FeedbackSemHubScreen} />
    <Stack.Screen name="FeedbackResponse" component={FeedbackResponseScreen} />
  </Stack.Navigator>
);
