import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AptitudeSolveScreen } from './screens/AptitudeSolveScreen';
import { ChallengesHubScreen } from './screens/ChallengesHubScreen';
import { CodingSolveScreen } from './screens/CodingSolveScreen';
import type { ChallengesStackParamList } from './types';

const Stack = createNativeStackNavigator<ChallengesStackParamList>();

export const ChallengesNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own PageHeader).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="ChallengesHub" component={ChallengesHubScreen} />
    <Stack.Screen name="AptitudeSolve" component={AptitudeSolveScreen} />
    <Stack.Screen name="CodingSolve" component={CodingSolveScreen} />
  </Stack.Navigator>
);
