import { StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@core/api';
import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';

import { Button } from './Button';

interface ErrorStateProps {
  /** Any thrown value; ApiError.messageKey is translated, else a generic message. */
  error?: unknown;
  onRetry?: () => void;
}

/** The standard ERROR state for failed queries/mutations. */
export const ErrorState = ({ error, onRetry }: ErrorStateProps): JSX.Element => {
  const theme = useTheme();
  const { t } = useTranslation();
  const messageKey = error instanceof ApiError ? error.messageKey : 'errors.unknown';
  // ApiError.messageKey is a runtime string; translate via a loosened t.
  const message = (t as (key: string) => string)(messageKey);

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{t('errors.boundaryTitle')}</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>{message}</Text>
      {onRetry ? (
        <Button title={t('common.retry')} onPress={onRetry} style={styles.action} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
  body: { marginTop: 8, fontSize: 14, textAlign: 'center' },
  action: { marginTop: 16 },
});
