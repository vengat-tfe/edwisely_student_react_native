// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { WallScreen } from './screens/WallScreen';
import type { ActivitywallStackParamList } from './types';

const Stack = createNativeStackNavigator<ActivitywallStackParamList>();

export const ActivitywallNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="ActivitywallHome" component={WallScreen} />
  </Stack.Navigator>
);
