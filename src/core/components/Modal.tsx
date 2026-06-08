import type { ReactNode } from 'react';
import { Modal as RNModal, Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@core/theme';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Dismiss when tapping the backdrop (default true). */
  dismissOnBackdrop?: boolean;
}

export const Modal = ({
  visible,
  onClose,
  children,
  dismissOnBackdrop = true,
}: ModalProps): JSX.Element => {
  const theme = useTheme();
  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={dismissOnBackdrop ? onClose : undefined}
      >
        <Pressable
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg },
          ]}
          // Stop propagation so taps inside the card don't dismiss.
          onPress={() => undefined}
        >
          {children}
        </Pressable>
      </Pressable>
    </RNModal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 480, padding: 20 },
});
