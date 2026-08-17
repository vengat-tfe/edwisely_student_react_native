// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AssignmentScreen } from './screens/AssignmentScreen';
import type { AssignmentStackParamList } from './types';

const Stack = createNativeStackNavigator<AssignmentStackParamList>();

export const AssignmentNavigator = (): JSX.Element => (
  // Single full-screen state-machine flow (each view draws its own header/hero).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="Assignment" component={AssignmentScreen} />
  </Stack.Navigator>
);
