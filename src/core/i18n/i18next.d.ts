// Makes t() keys fully typed and autocompleted from the English resource shape.
import 'i18next';

import type { AppResources } from './resources/en';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: AppResources };
  }
}
