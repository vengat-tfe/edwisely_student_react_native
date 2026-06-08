// Registers the api error-popup seam and shows the global error alert. Mounted
// once by AppProviders (inside i18n). Uses RN's native Alert — reliable on all
// platforms. Keeps core/api UI-free (it just calls the seam).
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { setApiErrorHandler } from '@core/api';
import { useTranslation } from '@core/i18n';

export const GlobalErrorHost = (): null => {
  const { t } = useTranslation();

  useEffect(() => {
    const translate = t as (key: string) => string;
    setApiErrorHandler((error) => {
      const message =
        typeof error.details === 'string' ? error.details : translate(error.messageKey);
      Alert.alert(translate('errors.boundaryTitle'), message, [{ text: translate('common.ok') }]);
    });
    return () => setApiErrorHandler(null);
  }, [t]);

  return null;
};
