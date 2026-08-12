import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { SubjectiveListScreen } from './screens/SubjectiveListScreen';
import { SubjectiveScreen } from './screens/SubjectiveScreen';
import { T } from './theme';
import type { SubjectiveStackParamList } from './types';

const Stack = createNativeStackNavigator<SubjectiveStackParamList>();

export const SubjectiveNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own header). The
  // list (activity wall) is the entry; tapping a tile opens SubjectiveScreen.
  // contentStyle matches the screen background so there's no white-card flash at
  // the top/corners while a screen loads or transitions.
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      gestureEnabled: false,
      contentStyle: { backgroundColor: T.bg },
    }}
  >
    <Stack.Screen name="SubjectiveList" component={SubjectiveListScreen} />
    {/* gestureEnabled:false — the exam (Restricted/monitored) must not be swiped away via the
      iOS left-edge back gesture. STATIC here (not a dynamic navigation.setOptions in the screen,
      which react-native-screens doesn't reliably apply to the native pop gesture once presented —
      that's why the earlier fix didn't hold). Every sub-screen (instructions/receipt/results) has
      its own Back button, so losing the swipe costs no navigation. Matches objective/coding. */}
    <Stack.Screen
      name="Subjective"
      component={SubjectiveScreen}
      options={{ gestureEnabled: false }}
    />
  </Stack.Navigator>
);
