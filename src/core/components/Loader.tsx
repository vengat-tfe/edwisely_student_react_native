import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';

import { useTheme } from '@core/theme';

interface LoaderProps {
  /** Fill the available space and center (use for full-screen Loading state). */
  fullscreen?: boolean;
  /** Optional text shown below the spinner, e.g. "Loading lesson plans…". */
  label?: string;
  /** Spinner color. Defaults to the theme primary (navy). */
  color?: string;
  /** Override the label text style (e.g. a module's Inter font family). */
  labelStyle?: StyleProp<TextStyle>;
}

/**
 * The standard LOADING state. Lists/details render this INLINE (inside the page
 * body — NOT a modal) while a query is pending. Pass `label` for a module-specific
 * line like "Loading courses…". For a blocking, screen-covering wait use
 * <LoadingOverlay> instead.
 */
export const Loader = ({
  fullscreen = true,
  label,
  color,
  labelStyle,
}: LoaderProps): JSX.Element => {
  const theme = useTheme();
  const tint = color ?? theme.colors.primary;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Loading'}
      style={fullscreen ? styles.fullscreen : styles.inline}
    >
      <ActivityIndicator color={tint} size="large" />
      {label ? (
        <Text
          style={[
            styles.label,
            { color: theme.colors.textMuted, fontFamily: theme.typography.fontFamilySerif },
            labelStyle,
          ]}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  fullscreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  inline: { paddingVertical: 24, alignItems: 'center', gap: 12 },
  label: { fontSize: 16, letterSpacing: 0.2 },
});
