// The module owns its routes. Mounted by the RootNavigator as a nested stack.
// Default platform push/pop animation (slide from right), same as casestudy.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { PracticeHomeScreen } from './screens/PracticeHomeScreen';
import { SubjectPickerScreen } from './screens/SubjectPickerScreen';
import { TestRunnerScreen } from './screens/TestRunnerScreen';
import { TopicPickerScreen } from './screens/TopicPickerScreen';
import type { PracticeTestsStackParamList } from './types';

const Stack = createNativeStackNavigator<PracticeTestsStackParamList>();

export const PracticeTestsNavigator = (): JSX.Element => (
  // Full-screen flow (no native header — each screen draws its own header).
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="PracticeHome" component={PracticeHomeScreen} />
    <Stack.Screen name="SubjectPicker" component={SubjectPickerScreen} />
    <Stack.Screen name="TopicPicker" component={TopicPickerScreen} />
    {/* gestureEnabled:false — a live test can't be swiped away (iOS); Android hardware
        back is intercepted in-screen and opens the exit confirm instead. */}
    <Stack.Screen
      name="TestRunner"
      component={TestRunnerScreen}
      options={{ gestureEnabled: false }}
    />
  </Stack.Navigator>
);
