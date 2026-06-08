/**
 * BUILD-TIME native brand values (require a native rebuild to change).
 * Consumed by app.config.ts. The app NAME lives here (Android app_name /
 * iOS CFBundleDisplayName) — deliberately NOT in the runtime flavorConfig.
 *
 * Imported by app.config.ts via a RELATIVE path because Expo evaluates the
 * config in Node before alias resolution is available.
 */
export interface NativeBrandConfig {
  /** Native display name: Android app_name + iOS CFBundleDisplayName. */
  appName: string;
  /** Expo slug. */
  slug: string;
  /** Deep-link / URL scheme. */
  scheme: string;
  /** Marketing version. */
  version: string;
  ios: { bundleIdentifier: string; buildNumber: string };
  android: { package: string; versionCode: number };
  /** Asset paths are relative to the brand folder root. */
  assets: {
    icon: string;
    splashImage: string;
    splashBackgroundColor: string;
    adaptiveIconForeground: string;
    adaptiveIconBackgroundColor: string;
  };
}

export const defineNative = (config: NativeBrandConfig): NativeBrandConfig => config;
