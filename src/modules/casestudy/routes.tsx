import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { CaseStudyListScreen } from './screens/CaseStudyListScreen';
import { CaseStudyScreen } from './screens/CaseStudyScreen';
import type { CaseStudyStackParamList } from './types';

const Stack = createNativeStackNavigator<CaseStudyStackParamList>();

export const CaseStudyNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own PageHeader).
  // The list shows the student's case studies; tapping one launches CaseStudyScreen.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="CaseStudyList" component={CaseStudyListScreen} />
    <Stack.Screen name="CaseStudy" component={CaseStudyScreen} />
  </Stack.Navigator>
);
