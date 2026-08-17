import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { CatchupScreen } from './screens/CatchupScreen';
import { TrackRunnerScreen } from './screens/TrackRunnerScreen';
import type { CatchupStackParamList } from './types';

const Stack = createNativeStackNavigator<CatchupStackParamList>();

export const CatchupNavigator = (): JSX.Element => (
  // No native header — every screen draws its own PageHeader.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="CatchupHome" component={CatchupScreen} />
    <Stack.Screen name="TrackRunner" component={TrackRunnerScreen} />
  </Stack.Navigator>
);
