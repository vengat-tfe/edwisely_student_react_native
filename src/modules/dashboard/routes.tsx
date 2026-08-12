import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { HomeScreen } from './screens/HomeScreen';
import { ModulePlaceholderScreen } from './screens/ModulePlaceholderScreen';
import type { DashboardStackParamList } from './types';

// ⚠️ RETIRED: the old `DashboardScreen` ("Student workspace") has been replaced by the new
// `HomeScreen` as the landing screen. The file is kept on disk (screens/DashboardScreen.tsx)
// for reference but is NO LONGER ROUTED. Delete it once the new Home is fully validated.

const Stack = createNativeStackNavigator<DashboardStackParamList>();

export const DashboardNavigator = (): JSX.Element => {
  return (
    <Stack.Navigator screenOptions={{ gestureEnabled: false }}>
      <Stack.Screen
        name="Home"
        // Landing screen — the redesigned student Home (own header/top bar + NavDrawer).
        component={HomeScreen}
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
