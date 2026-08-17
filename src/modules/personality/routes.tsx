import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { PersonalityScreen } from './screens/PersonalityScreen';
import type { PersonalityStackParamList } from './types';

const Stack = createNativeStackNavigator<PersonalityStackParamList>();

export const PersonalityNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="PersonalityHome" component={PersonalityScreen} />
  </Stack.Navigator>
);
