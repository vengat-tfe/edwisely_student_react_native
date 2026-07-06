import type { ConfigContext, ExpoConfig } from 'expo/config';

import type { NativeBrandConfig } from './src/core/config/native';

/**
 * Dynamic Expo config. APP_BRAND selects the brand folder; its native.ts drives
 * all BUILD-TIME native values. Expo maps `name` to Android app_name (strings.xml)
 * and iOS CFBundleDisplayName during prebuild — that is how the per-flavor app
 * NAME becomes a native value (not a runtime flavorConfig field).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const brand = process.env.APP_BRAND ?? 'edwisely';
  const brandRoot = `./brands/${brand}`;

  // Require the JSON (Node-safe). The sibling native.ts type-checks this shape.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const native = require(`${brandRoot}/native.json`) as NativeBrandConfig;

  // Brand assets store paths relative to the brand folder ('./assets/...').
  const asset = (p: string): string => `${brandRoot}${p.slice(1)}`;

  return {
    ...config,
    newArchEnabled: true, // RN New Architecture (required by react-native-mmkv v3; all our libs support it)
    name: native.appName, // -> strings.xml app_name + CFBundleDisplayName
    slug: native.slug,
    scheme: native.scheme,
    version: native.version,
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    icon: asset(native.assets.icon),
    ios: {
      bundleIdentifier: native.ios.bundleIdentifier,
      buildNumber: native.ios.buildNumber,
      supportsTablet: true,
      // Expose the app's Documents folder so files saved there (react-native-blob-util →
      // DocumentDir, used by Projects + Case Study downloads) are visible/accessible in the
      // Files app under "On My iPhone › <App>". iOS has no public Downloads folder; these
      // two keys are the platform-standard way to make sandbox downloads user-accessible.
      // Declared here (not the raw Info.plist) so they survive `expo prebuild --clean`.
      infoPlist: {
        UIFileSharingEnabled: true,
        LSSupportsOpeningDocumentsInPlace: true,
      },
    },
    android: {
      package: native.android.package,
      versionCode: native.android.versionCode,
      // CAMERA is needed so expo-image-picker's requestCameraPermissionsAsync
      // resolves correctly for the subjective-test "Take a photo" attach.
      permissions: ['android.permission.CAMERA'],
      adaptiveIcon: {
        foregroundImage: asset(native.assets.adaptiveIconForeground),
        backgroundColor: native.assets.adaptiveIconBackgroundColor,
      },
    },
    plugins: [
      'expo-dev-client',
      'expo-secure-store',
      'expo-localization',
      'expo-asset',
      // TRUE edge-to-edge (SDK 52 needs this lib — RN 0.76 isn't edge-to-edge by default).
      // Makes the app draw behind a transparent status + navigation bar so each screen's own
      // header paints the status-bar area and SLIDES with the navigation transition (native
      // feel). `Light` parent theme keeps a light window bg (the app is light-only). Bar ICON
      // style is driven at runtime via SystemBars.setStyle (NOT expo-status-bar, which uses
      // deprecated APIs under edge-to-edge). enforceNavigationBarContrast default (true) keeps
      // the nav bar readable without per-screen management.
      ['react-native-edge-to-edge', { android: { parentTheme: 'Light' } }],
      [
        'expo-font',
        {
          // Embed the prototype fonts into the native binary at build time so
          // they're always available (no runtime-load race). Family name = file
          // name without extension (e.g. 'Inter_400Regular').
          fonts: [
            './assets/fonts/Inter_400Regular.ttf',
            './assets/fonts/Inter_500Medium.ttf',
            './assets/fonts/Inter_600SemiBold.ttf',
            './assets/fonts/Inter_700Bold.ttf',
            './assets/fonts/JetBrainsMono_400Regular.ttf',
            './assets/fonts/JetBrainsMono_500Medium.ttf',
            './assets/fonts/JetBrainsMono_700Bold.ttf',
            './assets/fonts/InstrumentSerif_400Regular.ttf',
            './assets/fonts/InstrumentSerif_400Regular_Italic.ttf',
          ],
        },
      ],
      '@react-native-community/datetimepicker',
      [
        'expo-image-picker',
        {
          // Permission strings shown when the student attaches/captures an answer scan.
          photosPermission: 'Allow $(PRODUCT_NAME) to access your photos to attach answer scans.',
          cameraPermission:
            'Allow $(PRODUCT_NAME) to use the camera to photograph handwritten answers.',
        },
      ],
      // Pins Android ABIs to arm64-v8a on every prebuild (smaller/faster builds;
      // no need to pass -PreactNativeArchitectures by hand). See plugins/withAbiFilter.js.
      './plugins/withAbiFilter',
      // Re-applies Android release signing on every prebuild (creds come from
      // Gradle properties; safe/no-op for debug builds). See LOCAL_BUILD.md.
      './plugins/withReleaseSigning',
      // DISABLED: the vendored `react-native-exam-guard` package ships no Android
      // native code (no android/ folder, no com.examguard.ExamGuardPackage), so this
      // plugin's Gradle project include + MainApplication import break the Android
      // build ("No matching variant of project :react-native-exam-guard"). Re-enable
      // once exam-guard's Android native module is implemented. Android-only plugin —
      // iOS is unaffected either way.
      // './plugins/withExamGuard',
      // Patches the iOS Podfile so RN 0.76's vendored `fmt` builds under
      // Xcode 26.4 / clang 21 (sets FMT_USE_CONSTEVAL=0). Remove once RN ships
      // an fmt that compiles cleanly on current Xcode.
      './plugins/withFmtConstevalFix',
      [
        'expo-splash-screen',
        {
          image: asset(native.assets.splashImage),
          backgroundColor: native.assets.splashBackgroundColor,
          resizeMode: 'contain',
        },
      ],
    ],
    extra: {
      // Surfaced to runtime via expo-constants.
      // Brand config source of truth = @brand (flavorConfig);
      // environment config source of truth = @core/config/environments (keyed by appEnv).
      appBrand: brand,
      appEnv: process.env.APP_ENV ?? 'staging', // 'staging' | 'production'
      eas: { projectId: process.env.EAS_PROJECT_ID ?? '' },
      // Freshdesk Help Center creds (from .env / EAS secrets). Direct-from-app,
      // so these are embedded in the bundle. Consumed via @core/config/env.
      freshdesk: {
        domain: process.env.FRESHDESK_DOMAIN ?? '',
        apiKey: process.env.FRESHDESK_API_KEY ?? '',
      },
      // Freshchat webchat widget ("Chat with us"). Consumed via @core/config/env.
      freshchat: {
        scriptSrc: process.env.FRESHCHAT_SCRIPT_SRC ?? '',
        widgetId: process.env.FRESHCHAT_WIDGET_ID ?? '',
      },
    },
  };
};
