import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AroundScreen } from './screens/AroundScreen';
import type { AroundStackParamList } from './types';

const Stack = createNativeStackNavigator<AroundStackParamList>();

export const AroundNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — the screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="AroundHome" component={AroundScreen} />
  </Stack.Navigator>
);
