import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AttendanceScreen } from './screens/AttendanceScreen';
import type { AttendanceStackParamList } from './types';

const Stack = createNativeStackNavigator<AttendanceStackParamList>();

export const AttendanceNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="AttendanceHome" component={AttendanceScreen} />
  </Stack.Navigator>
);
