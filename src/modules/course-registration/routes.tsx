// The module owns its routes. Mounted by the RootNavigator as a nested stack.
// One route: a launcher that hands off to the ported native (UIKit) flow.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { CourseRegistrationLauncherScreen } from './screens/CourseRegistrationLauncherScreen';
import type { CourseRegistrationStackParamList } from './types';

const Stack = createNativeStackNavigator<CourseRegistrationStackParamList>();

export const CourseRegistrationNavigator = (): JSX.Element => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="CourseRegistrationHome" component={CourseRegistrationLauncherScreen} />
  </Stack.Navigator>
);
