import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { CaseStudyScreen } from './screens/CaseStudyScreen';
import type { CaseStudyStackParamList } from './types';

const Stack = createNativeStackNavigator<CaseStudyStackParamList>();

export const CaseStudyNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="CaseStudy" component={CaseStudyScreen} />
  </Stack.Navigator>
);
