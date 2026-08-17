import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { TimetableScreen } from './screens/TimetableScreen';
import type { TimetableStackParamList } from './types';

const Stack = createNativeStackNavigator<TimetableStackParamList>();

export const TimetableNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="TimetableHome" component={TimetableScreen} />
  </Stack.Navigator>
);
