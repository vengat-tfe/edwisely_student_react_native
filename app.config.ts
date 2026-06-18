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
    },
    android: {
      package: native.android.package,
      versionCode: native.android.versionCode,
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
      // Re-applies Android release signing on every prebuild (creds come from
      // Gradle properties; safe/no-op for debug builds). See LOCAL_BUILD.md.
      './plugins/withReleaseSigning',
      // Adds exam-guard Android permissions, Device Admin receiver, and
      // copies device_admin.xml — survives every expo prebuild.
      './plugins/withExamGuard',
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
    },
  };
};
