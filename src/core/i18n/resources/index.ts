import { en } from './en';
import { es } from './es';

// Supported languages live ENTIRELY here, shared by every brand.
export const resources = {
  en: { translation: en },
  es: { translation: es },
} as const;

export const supportedLanguages = Object.keys(resources) as Array<keyof typeof resources>;
export const defaultLanguage: keyof typeof resources = 'en';

export type { AppResources } from './en';
