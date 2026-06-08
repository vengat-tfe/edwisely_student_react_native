import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@core/theme';

import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** The standard EMPTY state for lists with no data. */
export const EmptyState = ({
  title,
  body,
  actionLabel,
  onAction,
}: EmptyStateProps): JSX.Element => {
  const theme = useTheme();
  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} variant="outline" onPress={onAction} style={styles.action} />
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
