// The module owns its routes. Mounted by the RootNavigator as a nested stack.
// Full-screen flow (no native header — each screen draws its own header).
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { DiscussionThreadScreen } from './screens/DiscussionThreadScreen';
import { DiscussionsScreen } from './screens/DiscussionsScreen';
import type { DiscussionsStackParamList } from './types';

const Stack = createNativeStackNavigator<DiscussionsStackParamList>();

export const DiscussionsNavigator = (): JSX.Element => (
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="DiscussionsHome" component={DiscussionsScreen} />
    <Stack.Screen name="DiscussionThread" component={DiscussionThreadScreen} />
  </Stack.Navigator>
);
