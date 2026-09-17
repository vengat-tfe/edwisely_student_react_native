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
  // Marketing version is PER-PLATFORM: Expo's single top-level `version` maps to both iOS
  // CFBundleShortVersionString and Android versionName, so to let them diverge each platform
  // carries its own `version` (applied by plugins/withPlatformVersions.js at prebuild).
  ios: {
    bundleIdentifier: string;
    buildNumber: string;
    version: string;
    /** App Store NUMERIC id (App Store Connect → App Information → Apple ID). Used ONLY to build the
     *  "Update Now" store link for the force-update flow — `itms-apps://apps.apple.com/app/id<appStoreId>`.
     *  iOS update DETECTION uses the bundle id (needs no App Store id), so a placeholder here still
     *  shows the force screen; fill the real id before release or the button opens the wrong app. */
    appStoreId: string;
  };
  android: { package: string; versionCode: number; version: string };
  /** Asset paths are relative to the brand folder root. */
  assets: {
    icon: string;
    splashImage: string;
    splashBackgroundColor: string;
    adaptiveIconForeground: string;
    adaptiveIconBackgroundColor: string;
    /**
     * Android FCM small-notification icon: a WHITE silhouette on a TRANSPARENT background
     * (Android 8.0+ requirement — otherwise a backgrounded push shows a white square).
     * Brand-relative (e.g. "./assets/notification-icon.png"). Applied by the
     * `withNotificationIcon` plugin, and only when the brand also has Firebase. OPTIONAL —
     * omit and Android falls back to the app icon. iOS ignores this (uses the app icon).
     */
    notificationIcon?: string;
    /** Android notification status-bar TINT color (hex, e.g. "#7E4A8E"). Optional; defaults to white. */
    notificationColor?: string;
  };
  /**
   * Firebase config files, brand-relative (like assets). OMIT the whole block for a brand
   * that has no Firebase project — the plugin + googleServicesFile are then skipped so
   * prebuild still works without the files. Place the files under `brands/<brand>/`.
   */
  firebase?: {
    /** Android google-services.json, brand-relative (e.g. "./google-services.json"). */
    googleServicesJson: string;
    /** iOS GoogleService-Info.plist, brand-relative (e.g. "./GoogleService-Info.plist"). */
    googleServicesPlist: string;
  };
}

export const defineNative = (config: NativeBrandConfig): NativeBrandConfig => config;
