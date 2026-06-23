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
  <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: T.bg } }}>
    <Stack.Screen name="SubjectiveList" component={SubjectiveListScreen} />
    <Stack.Screen name="Subjective" component={SubjectiveScreen} />
  </Stack.Navigator>
);
