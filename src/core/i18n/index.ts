/**
 * i18next setup — lives ENTIRELY in core and is shared by every brand.
 * Modules consume translations via the re-exported `useTranslation`/`t`.
 * Raw `i18next` import is ESLint-banned in modules.
 */
import { getLocales } from 'expo-localization';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import { defaultLanguage, resources, supportedLanguages } from './resources';

const deviceLanguage = getLocales()[0]?.languageCode ?? defaultLanguage;
const initialLanguage = supportedLanguages.includes(deviceLanguage as never)
  ? deviceLanguage
  : defaultLanguage;

void i18next.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: defaultLanguage,
  defaultNS: 'translation',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export { i18next };
export { useTranslation, Trans } from 'react-i18next';
export { resources, supportedLanguages, defaultLanguage } from './resources';
export type { AppResources } from './resources';

/** Imperative translate for non-React code (e.g. mapping an ApiError.messageKey). */
export const t = i18next.t.bind(i18next);
