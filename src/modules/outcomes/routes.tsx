import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { OutcomesScreen } from './screens/OutcomesScreen';
import type { OutcomesStackParamList } from './types';

const Stack = createNativeStackNavigator<OutcomesStackParamList>();

export const OutcomesNavigator = (): JSX.Element => (
  // No native header — the screen draws its own PageHeader.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="OutcomesHome" component={OutcomesScreen} />
  </Stack.Navigator>
);
