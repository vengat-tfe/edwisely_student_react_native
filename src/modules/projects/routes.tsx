import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ProjectsDetailScreen } from './screens/ProjectsDetailScreen';
import { ProjectsFeedbackScreen } from './screens/ProjectsFeedbackScreen';
import { ProjectsListScreen } from './screens/ProjectsListScreen';
import { ProjectsSubmitScreen } from './screens/ProjectsSubmitScreen';
import type { ProjectsStackParamList } from './types';

const Stack = createNativeStackNavigator<ProjectsStackParamList>();

export const ProjectsNavigator = (): JSX.Element => (
  // Internal flow as a native stack so List → Detail → Submit/Feedback push and pop
  // with the SAME platform animation (and the iOS edge-swipe-back gesture) as the
  // Dashboard → Projects transition. No native header — each screen draws its own.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="ProjectsList" component={ProjectsListScreen} />
    <Stack.Screen name="ProjectsDetail" component={ProjectsDetailScreen} />
    <Stack.Screen name="ProjectsSubmit" component={ProjectsSubmitScreen} />
    <Stack.Screen name="ProjectsFeedback" component={ProjectsFeedbackScreen} />
  </Stack.Navigator>
);
