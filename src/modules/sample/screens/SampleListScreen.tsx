// LIST pattern: useQuery + Screen + Loading / Empty states.
// Errors are GLOBAL (auto popup) — no inline error UI here. See CONVENTIONS.md.
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button, EmptyState, Loader, Screen } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';

import { useSampleList } from '../hooks/useSample';
import type { SampleItem, SampleStackParamList } from '../types';

type Props = NativeStackScreenProps<SampleStackParamList, 'SampleList'>;

export const SampleListScreen = ({ navigation }: Props): JSX.Element => {
  const { data, isLoading } = useSampleList();
  const theme = useTheme();
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading…" />
      </Screen>
    );
  }
  // No data covers both "empty result" and "request failed" (the error already popped up).
  if (!data || data.length === 0) {
    return (
      <Screen scroll={false}>
        <EmptyState
          title={t('states.emptyTitle')}
          body={t('states.emptyBody')}
          actionLabel={t('sample.createTitle')}
          onAction={() => navigation.navigate('SampleForm', {})}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} padded={false}>
      <FlatList<SampleItem>
        data={data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: theme.spacing.md }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('SampleDetail', { id: item.id })}
            style={[styles.row, { borderBottomColor: theme.colors.border }]}
          >
            <Text style={[styles.name, { color: theme.colors.text }]}>{item.name}</Text>
            <Text numberOfLines={1} style={{ color: theme.colors.textMuted }}>
              {item.description}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          <Button
            title={t('sample.createTitle')}
            variant="outline"
            onPress={() => navigation.navigate('SampleForm', {})}
            style={{ marginTop: theme.spacing.md }}
          />
        }
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  row: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
});
