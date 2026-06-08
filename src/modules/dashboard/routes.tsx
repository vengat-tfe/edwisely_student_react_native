import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { DashboardScreen } from './screens/DashboardScreen';
import { ModulePlaceholderScreen } from './screens/ModulePlaceholderScreen';
import type { DashboardStackParamList } from './types';

const Stack = createNativeStackNavigator<DashboardStackParamList>();

export const DashboardNavigator = (): JSX.Element => {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Dashboard"
        component={DashboardScreen}
        // No native header — the screen has its own "Student workspace" header.
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ModulePlaceholder"
        component={ModulePlaceholderScreen}
        options={({ route }) => ({ title: route.params.title })}
      />
    </Stack.Navigator>
  );
};
