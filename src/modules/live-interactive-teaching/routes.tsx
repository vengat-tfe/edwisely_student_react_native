import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { JoinSessionScreen } from './screens/JoinSessionScreen';
import { LessonLobbyScreen } from './screens/LessonLobbyScreen';
import { LessonResultScreen } from './screens/LessonResultScreen';
import { LessonScreen } from './screens/LessonScreen';
import { SurveyLobbyScreen } from './screens/SurveyLobbyScreen';
import { SurveyScreen } from './screens/SurveyScreen';
import type { LiveInteractiveTeachingStackParamList } from './types';

const Stack = createNativeStackNavigator<LiveInteractiveTeachingStackParamList>();

export const LiveInteractiveTeachingNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own PageHeader).
  // Each phase is its own screen so transitions are native pushes/pops: Join →
  // Lobby (wait) → Live (questions), with Live's back / "Back to home" exiting
  // the whole module back to the Dashboard.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="JoinSession" component={JoinSessionScreen} />
    {/* Wait + live runners: swipe-back disabled so "back" only exits to the
        Dashboard (via the header / hardware back), never to a stale screen. */}
    <Stack.Screen
      name="SurveyLobby"
      component={SurveyLobbyScreen}
      options={{ gestureEnabled: false }}
    />
    <Stack.Screen name="SurveyLive" component={SurveyScreen} options={{ gestureEnabled: false }} />
    <Stack.Screen
      name="LessonLobby"
      component={LessonLobbyScreen}
      options={{ gestureEnabled: false }}
    />
    <Stack.Screen name="LessonLive" component={LessonScreen} options={{ gestureEnabled: false }} />
    {/* Completed-session results, deep-linked from the Activity Wall "View Results" (feature 2).
        Standalone — no live runner; swipe-back is fine (it just exits to the wall). */}
    <Stack.Screen name="LessonResult" component={LessonResultScreen} />
  </Stack.Navigator>
);
