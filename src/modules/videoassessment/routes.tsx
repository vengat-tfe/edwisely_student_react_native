// The module owns its routes. Mounted by the RootNavigator as a nested stack.
// All screens draw their own headers (custom gradient / bar), so native headers off.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AssessmentFlowScreen } from './screens/AssessmentFlowScreen';
import { ResultQScreen } from './screens/ResultQScreen';
import { ResultsListScreen } from './screens/ResultsListScreen';
import type { VideoassessmentStackParamList } from './types';

const Stack = createNativeStackNavigator<VideoassessmentStackParamList>();

export const VideoassessmentNavigator = (): JSX.Element => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="VideoAssessmentFlow" component={AssessmentFlowScreen} />
    <Stack.Screen name="VideoAssessmentResults" component={ResultsListScreen} />
    <Stack.Screen name="VideoAssessmentResultQ" component={ResultQScreen} />
  </Stack.Navigator>
);
