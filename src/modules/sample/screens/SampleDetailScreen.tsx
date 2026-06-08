// DETAIL pattern: useQuery driven by a typed route param.
// Errors are GLOBAL (auto popup) — no inline error UI. See CONVENTIONS.md.
import { StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button, EmptyState, Loader, Screen } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';

import { useSampleDetail } from '../hooks/useSample';
import type { SampleStackParamList } from '../types';

type Props = NativeStackScreenProps<SampleStackParamList, 'SampleDetail'>;

export const SampleDetailScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id } = route.params;
  const { data, isLoading } = useSampleDetail(id);
  const theme = useTheme();
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <Loader />
      </Screen>
    );
  }
  // No data = not found or failed (the error already popped up).
  if (!data) {
    return (
      <Screen scroll={false}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={[styles.name, { color: theme.colors.text }]}>{data.name}</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>{data.description}</Text>
      <Button
        title={t('common.edit')}
        onPress={() => navigation.navigate('SampleForm', { id: data.id })}
        style={{ marginTop: theme.spacing.lg }}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  name: { fontSize: 24, fontWeight: '700', marginBottom: 12 },
  body: { fontSize: 16, lineHeight: 24 },
});
