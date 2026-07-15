// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { MentoringHomeScreen } from './screens/MentoringHomeScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import type { MentoringStackParamList } from './types';

const Stack = createNativeStackNavigator<MentoringStackParamList>();

// No native header — every screen draws its own gradient Header (see components/atoms.tsx).
export const MentoringNavigator = (): JSX.Element => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="MentoringHome" component={MentoringHomeScreen} />
    <Stack.Screen name="Messages" component={MessagesScreen} />
  </Stack.Navigator>
);
