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
      // Prefer what the server actually said. `details` is the raw body: sometimes a plain
      // string, more often an object like { status, message, data } — and its `message` is
      // written for the student ("Test is already submitted!"), which beats the generic
      // per-kind translation every time. Falls back to the i18n text when there is none.
      const body = error.details as { message?: unknown } | string | undefined;
      const serverMessage =
        typeof body === 'string' ? body : typeof body?.message === 'string' ? body.message : null;
      const message = serverMessage?.trim() ? serverMessage : translate(error.messageKey);
      showAlert(message, undefined, translate('errors.boundaryTitle'));
    });
    return () => setApiErrorHandler(null);
  }, [t]);

  return null;
};
