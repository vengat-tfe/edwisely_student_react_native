import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@core/theme';

interface LoadingOverlayProps {
  /** Show/hide the overlay. */
  visible: boolean;
  /**
   * Contextual text under the spinner for BLOCKING ops, e.g. "Generating…",
   * "Saving…". Omit for a spinner-only card. Avoid generic "Loading…".
   */
  label?: string;
  /** Spinner color. Defaults to the theme primary (navy). */
  color?: string;
}

/**
 * The standard BLOCKING loader: a modal that dims the screen + a centered card
 * with a spinner and optional contextual text. Use for actions the user must wait
 * on (AI generate, save-then-navigate, streaming). For in-page list/initial loads
 * use the inline <Loader> instead — this one blocks interaction.
 *
 * Replaces the per-module `LoaderOverlay` copies; theme-aware so every module
 * matches. Back-button dismissal is intentionally blocked while loading.
 */
export const LoadingOverlay = ({ visible, label, color }: LoadingOverlayProps): JSX.Element => {
  const theme = useTheme();
  const tint = color ?? theme.colors.primary;
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        /* Block back-button dismissal while loading */
      }}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg },
          ]}
        >
          <ActivityIndicator size="large" color={tint} />
          {label ? <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text> : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,20,18,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    minWidth: 160,
    paddingHorizontal: 24,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 12,
    shadowColor: '#141412',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 10,
  },
  label: { fontSize: 13, fontWeight: '500', letterSpacing: 0.2 },
});
