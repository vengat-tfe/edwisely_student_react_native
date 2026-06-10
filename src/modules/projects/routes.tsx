import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ProjectsScreen } from './screens/ProjectsScreen';
import type { ProjectsStackParamList } from './types';

const Stack = createNativeStackNavigator<ProjectsStackParamList>();

export const ProjectsNavigator = (): JSX.Element => (
  // Single full-screen orchestrator (list → detail → submit/feedback are internal
  // views). No native header — each view draws its own.
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ProjectsHome" component={ProjectsScreen} />
  </Stack.Navigator>
);
