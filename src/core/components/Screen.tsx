/**
 * The mandatory screen wrapper: SafeArea + keyboard avoidance + optional scroll.
 * EVERY module screen renders inside <Screen> (enforced by convention + review).
 */
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@core/theme';

interface ScreenProps {
  children: ReactNode;
  /** Scrollable body (default true). Set false for full-bleed/list screens. */
  scroll?: boolean;
  /** Apply default horizontal/vertical padding (default true). */
  padded?: boolean;
  /** Safe-area edges to inset (default top + bottom). */
  edges?: readonly Edge[];
  style?: ViewStyle;
}

export const Screen = ({
  children,
  scroll = true,
  padded = true,
  edges = ['top', 'bottom'],
  style,
}: ScreenProps): JSX.Element => {
  const theme = useTheme();
  const contentStyle: ViewStyle = {
    flexGrow: 1,
    padding: padded ? theme.spacing.md : 0,
  };

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.fill, { backgroundColor: theme.colors.background }, style]}
    >
      {scroll ? (
        <KeyboardAwareScrollView
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
          bottomOffset={theme.spacing.lg}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View style={[styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({ fill: { flex: 1 } });
