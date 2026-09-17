import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { LiveSurveyResultScreen } from './screens/LiveSurveyResultScreen';
import { LiveSurveyScreen } from './screens/LiveSurveyScreen';
import type { LiveSurveyStackParamList } from './types';

const Stack = createNativeStackNavigator<LiveSurveyStackParamList>();

export const LiveSurveyNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="LiveSurveyHome" component={LiveSurveyScreen} />
    <Stack.Screen name="LiveSurveyResult" component={LiveSurveyResultScreen} />
  </Stack.Navigator>
);
