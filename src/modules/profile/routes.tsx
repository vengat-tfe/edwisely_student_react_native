import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ProfileScreen } from './screens/ProfileScreen';
import type { ProfileStackParamList } from './types';

const Stack = createNativeStackNavigator<ProfileStackParamList>();

export const ProfileNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own hero).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="ProfileHome" component={ProfileScreen} />
  </Stack.Navigator>
);
