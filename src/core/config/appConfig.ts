/**
 * GLOBAL app configuration — app-wide, NOT per-brand and NOT per-environment.
 * Use this for constants that are the same across every brand/flavor (legal
 * links, support URLs, etc.). Per-brand values belong in the brand's
 * flavor.config.ts; per-environment values belong in @core/config/environments.
 */
export interface AppConfig {
  /** Legal documents opened in the in-app WebView (Terms / Privacy / …). */
  legal: {
    termsUrl: string;
    privacyUrl: string;
  };
}

export const appConfig: AppConfig = {
  legal: {
    // TODO: replace with the real Terms & Privacy Policy URLs.
    termsUrl: 'https://www.edwisely.com/terms-and-conditions',
    privacyUrl: 'https://www.edwisely.com/privacy-policy',
  },
};
