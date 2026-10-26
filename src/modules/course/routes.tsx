import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { CourseDetailScreen } from './screens/CourseDetailScreen';
import { CoursesListScreen } from './screens/CoursesListScreen';
import { SelfLearnScreen } from './screens/SelfLearnScreen';
import type { CourseStackParamList } from './types';

const Stack = createNativeStackNavigator<CourseStackParamList>();

export const CourseNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own header/hero).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="CoursesList" component={CoursesListScreen} />
    <Stack.Screen name="CourseDetail" component={CourseDetailScreen} />
    <Stack.Screen name="SelfLearn" component={SelfLearnScreen} />
  </Stack.Navigator>
);
