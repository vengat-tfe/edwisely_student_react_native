import { StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@core/config/env';
import { useNetwork } from '@core/hooks';
import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';

/** Global offline banner. Rendered once by AppProviders; gated by a feature flag. */
export const OfflineBanner = (): JSX.Element | null => {
  const { isConnected } = useNetwork();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  if (isConnected || !env.flavor.featureFlags.offlineBanner) return null;

  return (
    <Text
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors.error,
          color: theme.colors.onPrimary,
          paddingTop: insets.top + 6,
        },
      ]}
    >
      {t('network.offline')}
    </Text>
  );
};

const styles = StyleSheet.create({
  // width:100% so it's a full-width banner, not a content-sized box in the corner.
  banner: { width: '100%', textAlign: 'center', paddingBottom: 6, fontSize: 13, fontWeight: '600' },
});
