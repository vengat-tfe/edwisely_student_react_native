// Temporary target for dashboard tiles whose real module isn't built yet.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { EmptyState, Screen } from '@core/components';
import { useTranslation } from '@core/i18n';

import type { DashboardStackParamList } from '../types';

type Props = NativeStackScreenProps<DashboardStackParamList, 'ModulePlaceholder'>;

export const ModulePlaceholderScreen = ({ route }: Props): JSX.Element => {
  const { t } = useTranslation();
  return (
    <Screen scroll={false}>
      <EmptyState title={route.params.title} body={t('dashboard.comingSoon')} />
    </Screen>
  );
};
