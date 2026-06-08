import { StyleSheet, Text } from 'react-native';

import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';

import { Button } from './Button';
import { Modal } from './Modal';

interface ErrorAlertProps {
  visible: boolean;
  message: string;
  onClose: () => void;
}

/** The global error popup (title + message + OK). Driven by GlobalErrorHost. */
export const ErrorAlert = ({ visible, message, onClose }: ErrorAlertProps): JSX.Element => {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <Modal visible={visible} onClose={onClose} dismissOnBackdrop={false}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{t('errors.boundaryTitle')}</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>{message}</Text>
      <Button title={t('common.ok')} onPress={onClose} style={styles.button} />
    </Modal>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  body: { fontSize: 14, marginBottom: 20 },
  button: { alignSelf: 'flex-end', minWidth: 120 },
});
