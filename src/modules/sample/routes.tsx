import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useTranslation } from '@core/i18n';

import { SampleDetailScreen } from './screens/SampleDetailScreen';
import { SampleFormScreen } from './screens/SampleFormScreen';
import { SampleListScreen } from './screens/SampleListScreen';
import type { SampleStackParamList } from './types';

const Stack = createNativeStackNavigator<SampleStackParamList>();

export const SampleNavigator = (): JSX.Element => {
  const { t } = useTranslation();
  return (
    <Stack.Navigator screenOptions={{ gestureEnabled: false }}>
      <Stack.Screen
        name="SampleList"
        component={SampleListScreen}
        options={{ title: t('sample.listTitle') }}
      />
      <Stack.Screen
        name="SampleDetail"
        component={SampleDetailScreen}
        options={{ title: t('sample.detailTitle') }}
      />
      <Stack.Screen
        name="SampleForm"
        component={SampleFormScreen}
        options={({ route }) => ({
          title: route.params?.id ? t('sample.editTitle') : t('sample.createTitle'),
        })}
      />
    </Stack.Navigator>
  );
};
