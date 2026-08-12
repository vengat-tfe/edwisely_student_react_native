// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useTranslation } from '@core/i18n';

import { CodingAssessmentInstructionsScreen } from './screens/CodingAssessmentInstructionsScreen';
import { CodingAssessmentListScreen } from './screens/CodingAssessmentListScreen';
import { CodingAssessmentResultProblemScreen } from './screens/CodingAssessmentResultProblemScreen';
import { CodingAssessmentResultScreen } from './screens/CodingAssessmentResultScreen';
import { CodingAssessmentSubmittedScreen } from './screens/CodingAssessmentSubmittedScreen';
import { CodingAssessmentTestScreen } from './screens/CodingAssessmentTestScreen';
import type { CodingAssessmentStackParamList } from './types';

const Stack = createNativeStackNavigator<CodingAssessmentStackParamList>();

export const CodingAssessmentNavigator = (): JSX.Element => {
  const { t } = useTranslation();
  return (
    <Stack.Navigator screenOptions={{ gestureEnabled: false }}>
      <Stack.Screen
        name="CodingAssessmentList"
        component={CodingAssessmentListScreen}
        options={{ title: t('codingAssessment.listTitle') }}
      />
      <Stack.Screen
        name="CodingAssessmentInstructions"
        component={CodingAssessmentInstructionsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CodingAssessmentTest"
        component={CodingAssessmentTestScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="CodingAssessmentSubmitted"
        component={CodingAssessmentSubmittedScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="CodingAssessmentResult"
        component={CodingAssessmentResultScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="CodingAssessmentResultProblem"
        component={CodingAssessmentResultProblemScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};
