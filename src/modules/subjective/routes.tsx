import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { SubjectiveScreen } from './screens/SubjectiveScreen';
import type { SubjectiveStackParamList } from './types';

const Stack = createNativeStackNavigator<SubjectiveStackParamList>();

export const SubjectiveNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own headers).
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Subjective" component={SubjectiveScreen} />
  </Stack.Navigator>
);
