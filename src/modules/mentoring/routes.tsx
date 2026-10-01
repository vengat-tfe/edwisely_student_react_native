// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useCounsellingLiveFeed } from './hooks/useCounselling';
import { useMentoringLiveFeed } from './hooks/useMentoring';
import { MentoringHomeScreen } from './screens/MentoringHomeScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import type { MentoringStackParamList } from './types';

const Stack = createNativeStackNavigator<MentoringStackParamList>();

// No native header — every screen draws its own gradient Header (see components/atoms.tsx).
// The student-channel live feed is subscribed HERE (mount-scoped) so it survives
// pushing Messages over Home — see useMentoringLiveFeed.
export const MentoringNavigator = (): JSX.Element => {
  useMentoringLiveFeed();
  useCounsellingLiveFeed();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MentoringHome" component={MentoringHomeScreen} />
      <Stack.Screen name="Messages" component={MessagesScreen} />
    </Stack.Navigator>
  );
};
