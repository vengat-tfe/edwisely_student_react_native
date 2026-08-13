import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { PlannerScreen } from './screens/PlannerScreen';
import type { PlannerStackParamList } from './types';

const Stack = createNativeStackNavigator<PlannerStackParamList>();

export const PlannerNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="PlannerHome" component={PlannerScreen} />
  </Stack.Navigator>
);
