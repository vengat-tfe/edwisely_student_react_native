// Registers the api error-popup seam and shows the global error alert via the
// shared cross-platform dialog (<DialogHost/>), so API errors use the same themed,
// app-font popup as the rest of the app. Keeps core/api UI-free (it calls the seam).
import { useEffect } from 'react';

import { setApiErrorHandler } from '@core/api';
import { useTranslation } from '@core/i18n';
import { showAlert } from '@core/utils';

export const GlobalErrorHost = (): null => {
  const { t } = useTranslation();

  useEffect(() => {
    const translate = t as (key: string) => string;
    setApiErrorHandler((error) => {
      const message =
        typeof error.details === 'string' ? error.details : translate(error.messageKey);
      showAlert(message, undefined, translate('errors.boundaryTitle'));
    });
    return () => setApiErrorHandler(null);
  }, [t]);

  return null;
};
