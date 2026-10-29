import type { BrandThemeTokens } from '@core/theme/types';
import type { ModuleId } from '@core/module/types';

/**
 * RUNTIME flavor configuration (hot-reloadable JS, no native rebuild).
 * Build-time native values (app name, bundle id, icons, splash) are NOT here —
 * they live in app.config.ts driven by the brand folder.
 *
 * Hard rules:
 *  - NO stringOverrides (copy lives in @core/i18n, shared by all brands).
 *  - The brand app NAME is a native value, not a field here.
 *  - NO apiBaseUrl here — the base URL is ENVIRONMENT-driven (see
 *    @core/config/environments), not brand-driven.
 */
export interface FeatureFlags {
  /** Allow biometric unlock on the login screen. */
  biometricLogin: boolean;
  /** Show the offline banner from useNetwork. */
  offlineBanner: boolean;
  /** Brand DEFAULT for the attendance feature. The runtime API (dashboard stats
   *  `attendance_enabled`) overrides this; this value is the fallback before/without the API.
   *  Resolve + read via `useFeature('attendance')`. */
  needAttendance: boolean;
  /** Brand DEFAULT for course registration. Same contract as `needAttendance`: the
   *  runtime API value (`should_display_course_registration`) overrides this, and this
   *  is only the fallback before/without the API. Resolve + read via
   *  `useFeature('courseRegistration')`.
   *
   *  NOTE the feature is iOS-only today (a UIKit port — see nativefeatures/README.md);
   *  turning this on for a brand does not make it appear on Android. */
  needCourseRegistration: boolean;
  /** Open module ids gate further flags as the product grows. */
  [flag: string]: boolean;
}

/** Per-brand login-screen display config (set when authoring a brand). */
export interface LoginBranding {
  /** Brand display name driving all product / AI branding. A trailing ".ai"
   *  (case-insensitive) opts the brand INTO AI branding (AI labels + a ".ai" logo,
   *  e.g. 'Edwisely.ai'); a plain name (e.g. 'Rmk', 'SAIL') turns it off. This is
   *  the single data toggle — derived strings live in @core/config/brandStrings.
   *  NOT the native app name — purely the display label. */
  displayName: string;
  /** Domain shown after the static "Secure sign-in · " text (e.g. 'edwisely.com'). */
  domain: string;
}

export interface FlavorConfig {
  /** Stable brand identity, e.g. 'edwisely'. Matches brands/<brandId>/. */
  brandId: string;
  /** College ids this brand serves (a brand may cover multiple colleges). */
  collegeIds: number[];
  /** Runtime theme tokens (light + dark). Drives @core/theme. */
  theme: BrandThemeTokens;
  /** Login-screen branding (display name + secure-sign-in domain). */
  login: LoginBranding;
  /** Which modules this flavor ships. Drives navigation + store composition. */
  enabledModules: ModuleId[];
  /** Runtime feature gates. */
  featureFlags: FeatureFlags;
  /** Freshchat "Chat with us" widget id — brand-level; the loader script src is
   *  ENVIRONMENT config (see @core/config/environments). Omit → chat popup hidden. */
  freshchat?: { widgetId: string };
  /** Per-brand Datadog RUM toggle. Omit → Datadog is OFF for this brand (the @core/datadog
   *  seam no-ops, nothing is sent). Credentials / site / first-party hosts stay
   *  environment-level (@core/config/environments DATADOG — one shared RUM app, split in the
   *  dashboard by the `brand` attribute); this flag only gates whether the SDK initializes. */
  datadog?: { enabled: boolean };
}

/** Helper for brands to author a config with full type-checking + inference. */
export const defineFlavor = (config: FlavorConfig): FlavorConfig => config;
