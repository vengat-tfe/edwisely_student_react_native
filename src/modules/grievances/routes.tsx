// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { GrievanceDetailScreen } from './screens/GrievanceDetailScreen';
import { GrievanceFormScreen } from './screens/GrievanceFormScreen';
import { GrievanceListScreen } from './screens/GrievanceListScreen';
import type { GrievancesStackParamList } from './types';

const Stack = createNativeStackNavigator<GrievancesStackParamList>();

// No native header — every screen draws its own AppHeader.
export const GrievancesNavigator = (): JSX.Element => (
  <Stack.Navigator
    initialRouteName="GrievanceList"
    screenOptions={{ headerShown: false, gestureEnabled: false }}
  >
    <Stack.Screen name="GrievanceList" component={GrievanceListScreen} />
    <Stack.Screen name="GrievanceForm" component={GrievanceFormScreen} />
    <Stack.Screen name="GrievanceDetail" component={GrievanceDetailScreen} />
  </Stack.Navigator>
);
