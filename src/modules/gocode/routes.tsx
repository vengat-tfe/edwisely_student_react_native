import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { EditorScreen } from './screens/EditorScreen';
import { GoCodeExploreScreen } from './screens/GoCodeExploreScreen';
import { GoCodeHomeScreen } from './screens/GoCodeHomeScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { ProblemDetailScreen } from './screens/ProblemDetailScreen';
import { RunOutputScreen } from './screens/RunOutputScreen';
import { SolutionScreen } from './screens/SolutionScreen';
import { SubmitSuccessScreen } from './screens/SubmitSuccessScreen';
import { TrackDetailScreen } from './screens/TrackDetailScreen';
import {
  WizardGeneratingScreen,
  WizardGoalScreen,
  WizardReviewScreen,
  WizardTopicsScreen,
} from './screens/WizardScreens';
import type { GoCodeStackParamList } from './types';

const Stack = createNativeStackNavigator<GoCodeStackParamList>();

export const GoCodeNavigator = (): JSX.Element => (
  // No native header — every screen draws its own hero/PageHeader.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="GoCodeHome" component={GoCodeHomeScreen} />
    <Stack.Screen name="GoCodeExplore" component={GoCodeExploreScreen} />
    <Stack.Screen name="TrackDetail" component={TrackDetailScreen} />
    <Stack.Screen name="ProblemDetail" component={ProblemDetailScreen} />
    <Stack.Screen name="Editor" component={EditorScreen} />
    <Stack.Screen name="RunOutput" component={RunOutputScreen} />
    <Stack.Screen name="SubmitSuccess" component={SubmitSuccessScreen} />
    <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
    <Stack.Screen name="Solution" component={SolutionScreen} />
    {/* Wizard (MOCK) — transparent modals over the home behind a scrim. */}
    <Stack.Group screenOptions={{ presentation: 'transparentModal', animation: 'fade' }}>
      <Stack.Screen name="WizardGoal" component={WizardGoalScreen} />
      <Stack.Screen name="WizardTopics" component={WizardTopicsScreen} />
      <Stack.Screen name="WizardGenerating" component={WizardGeneratingScreen} />
      <Stack.Screen name="WizardReview" component={WizardReviewScreen} />
    </Stack.Group>
  </Stack.Navigator>
);
