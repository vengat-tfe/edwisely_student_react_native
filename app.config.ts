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
  const appEnv = process.env.APP_ENV ?? 'staging'; // 'staging' | 'production'
  const brandRoot = `./brands/${brand}`;

  // Require the JSON (Node-safe). The sibling native.ts type-checks this shape.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const native = require(`${brandRoot}/native.json`) as NativeBrandConfig;

  // Suffix the INSTALLED app name per build environment (Android app_name / iOS
  // CFBundleDisplayName). native.json keeps the clean source name; only the build-time
  // APP_ENV decides the visible suffix — a production build shows "… Prod". NOTE: this
  // is display-name only; staging & prod still share one bundle/package id, so they
  // can't coexist on one device (that would need distinct ids + matching google-services).
  const NAME_SUFFIX: Record<string, string> = { staging: ' Debug', production: '' };
  const appName = `${native.appName}${NAME_SUFFIX[appEnv] ?? ''}`;

  // Brand assets store paths relative to the brand folder ('./assets/...').
  const asset = (p: string): string => `${brandRoot}${p.slice(1)}`;

  // Brand Firebase config files (google-services.json / GoogleService-Info.plist). Present
  // ONLY when the brand declares `firebase` in native.json AND you've placed the files under
  // brands/<brand>/. When absent, the Firebase plugin + googleServicesFile are skipped so
  // prebuild still succeeds for a brand without Firebase.
  const fb = native.firebase;
  const googleServicesJson = fb ? asset(fb.googleServicesJson) : undefined;
  const googleServicesPlist = fb ? asset(fb.googleServicesPlist) : undefined;

  // Android FCM small-notification icon (white silhouette / transparent bg) + tint. Only
  // meaningful with Firebase, so gated on `fb` AND the brand declaring the asset. iOS uses
  // the app icon — nothing to set there.
  const notificationIconSrc =
    fb && native.assets.notificationIcon ? asset(native.assets.notificationIcon) : undefined;
  const notificationColor = native.assets.notificationColor ?? '#FFFFFF';

  // Typed so the inline `['expo-build-properties', {…}]` entry is a proper plugin tuple, not a
  // widened `(string | {…})[]` — otherwise it pollutes the whole `plugins` array's element type.
  type PluginEntry = NonNullable<ExpoConfig['plugins']>[number];
  const firebasePlugins: PluginEntry[] = fb
    ? [
        '@react-native-firebase/app',
        '@react-native-firebase/messaging',
        '@react-native-firebase/crashlytics',
        // @react-native-firebase/firestore has no config plugin — the base `app` plugin + the
        // installed native pod cover it (nothing to list here).
      ]
    : [];

  // Native build knobs — ALWAYS applied (brand-independent), single expo-build-properties entry:
  // • android.targetSdkVersion 36 (Android 16) — Play Store's target-API requirement. compileSdk is
  //   pinned to 36 too, since you can't target higher than you compile against. Needs SDK Platform
  //   36 + build-tools 36 installed and AGP >= 8.6. The app is already edge-to-edge, so the main
  //   API 35/36 behaviour change is handled.
  // • android.minSdkVersion 26 — the Android counterpart of the iOS 15.5 bump below:
  //   react-native-vision-camera-face-detector (→ @core/faceproctor) declares minSdk 26, so the
  //   Expo default 24 fails the manifest merger. Drops Android 7.0/7.1 (API 24–25).
  // • ios.deploymentTarget 15.5 — GoogleMLKit/FaceDetection (react-native-vision-camera-face-detector
  //   → @core/faceproctor) requires iOS ≥ 15.5; the Expo default 15.1 fails `pod install`.
  // • ios.useFrameworks 'static' — REQUIRED by @react-native-firebase on iOS; added ONLY when the
  //   brand ships Firebase (a non-Firebase brand must NOT force static frameworks).
  const buildPropertiesPlugin: PluginEntry[] = [
    [
      'expo-build-properties',
      {
        android: { minSdkVersion: 26, targetSdkVersion: 36, compileSdkVersion: 36 },
        ios: { deploymentTarget: '15.5', ...(fb ? { useFrameworks: 'static' } : {}) },
      },
    ],
  ];

  // Android FCM notification icon plugin — typed as PluginEntry[] so the tuple isn't widened.
  const notificationPlugin: PluginEntry[] = notificationIconSrc
    ? [
        [
          './plugins/withNotificationIcon',
          { iconPath: notificationIconSrc, color: notificationColor },
        ],
      ]
    : [];

  return {
    ...config,
    newArchEnabled: true, // RN New Architecture (required by react-native-mmkv v3; all our libs support it)
    name: appName, // native.appName + env suffix -> strings.xml app_name + CFBundleDisplayName
    slug: native.slug,
    scheme: native.scheme,
    // Marketing version is PER-PLATFORM (native.ios.version / native.android.version). Expo requires
    // a single top-level `version`, so we seed it with the iOS value as the base; the Android value
    // is then overridden at prebuild by ./plugins/withPlatformVersions (build.gradle versionName).
    version: native.ios.version,
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    icon: asset(native.assets.icon),
    ios: {
      bundleIdentifier: native.ios.bundleIdentifier,
      buildNumber: native.ios.buildNumber,
      supportsTablet: true,
      // Brand GoogleService-Info.plist (undefined when the brand has no Firebase → skipped).
      googleServicesFile: googleServicesPlist,
      // Push Notifications capability. 'development' for dev-client / local Xcode builds;
      // an EAS release build overrides this to 'production' from its credentials.
      entitlements: fb ? { 'aps-environment': 'development' } : undefined,
      // Expose the app's Documents folder so files saved there (react-native-blob-util →
      // DocumentDir, used by Projects + Case Study downloads) are visible/accessible in the
      // Files app under "On My iPhone › <App>". iOS has no public Downloads folder; these
      // two keys are the platform-standard way to make sandbox downloads user-accessible.
      // Declared here (not the raw Info.plist) so they survive `expo prebuild --clean`.
      infoPlist: {
        UIFileSharingEnabled: true,
        LSSupportsOpeningDocumentsInPlace: true,
        // Export compliance: the app uses only standard/exempt encryption (HTTPS/TLS,
        // OS Keychain via expo-secure-store, Firebase over TLS) — no custom crypto. This
        // declares the exemption so App Store Connect stops flagging "Missing Compliance"
        // on every upload. Set to true only if proprietary/non-exempt encryption is added.
        ITSAppUsesNonExemptEncryption: false,
        // Bluetooth purpose string. react-native-permissions compiles its CoreBluetooth
        // handler into the binary, so App Store review requires this key (ITMS-90683)
        // even though it's referenced via that SDK. Declared here so it survives prebuild.
        NSBluetoothAlwaysUsageDescription:
          'Edwisely Student uses Bluetooth to connect with nearby devices.',
        // Face ID purpose string — react-native-exam-guard's iOS pre-flight checks the device
        // has a secure lock screen (biometry) before an exam. iOS-only; Android's exam-guard
        // config comes from the library's own AndroidManifest merge.
        NSFaceIDUsageDescription:
          'Used to confirm your device has a secure lock screen before starting an exam.',
        // Force full screen: disable iPad Slide Over / Split View so a "Force Full Screen"
        // proctored test can't run alongside another app. App-wide (there's no per-screen lever);
        // the in-app SPLIT_SCREEN_DETECTED handler is the backstop. Android equivalent is the
        // withForceFullscreen plugin (android:resizeableActivity=false).
        UIRequiresFullScreen: true,
        // Let FCM deliver data pushes while backgrounded.
        ...(fb ? { UIBackgroundModes: ['remote-notification'] } : {}),
      },
    },
    android: {
      package: native.android.package,
      versionCode: native.android.versionCode,
      // CAMERA is needed so expo-image-picker's requestCameraPermissionsAsync resolves
      // correctly for the subjective-test "Take a photo" attach. POST_NOTIFICATIONS is the
      // Android 13+ runtime permission FCM needs to show notifications.
      permissions: [
        'android.permission.CAMERA',
        // RECORD_AUDIO: video-assessment records a spoken answer, and @core/faceproctor's
        // VisionCamera records with audio. (CAMERA above also covers face-proctoring.)
        'android.permission.RECORD_AUDIO',
        ...(fb ? ['android.permission.POST_NOTIFICATIONS'] : []),
      ],
      // Brand google-services.json (undefined when the brand has no Firebase → skipped).
      googleServicesFile: googleServicesJson,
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
      'expo-video',
      // Firebase (FCM push). Added ONLY when the brand ships Firebase config files, so a
      // brand without Firebase prebuilds cleanly. `useFrameworks: static` is REQUIRED by
      // @react-native-firebase on iOS. Prebuild wires google-services.json (Android) +
      // GoogleService-Info.plist (iOS) natively — nothing to touch per-platform by hand.
      ...firebasePlugins,
      // Android targetSdk + iOS deploymentTarget/useFrameworks (see buildPropertiesPlugin above).
      ...buildPropertiesPlugin,
      // Android FCM small-notification icon + tint (white silhouette). Brand + Firebase gated.
      ...notificationPlugin,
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
      [
        // Live QR join-code scanning (Live Interactive Teaching). iOS camera usage string;
        // Android CAMERA permission is already declared above.
        'expo-camera',
        {
          cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to scan a live session QR.',
        },
      ],
      [
        // react-native-vision-camera — powers @core/faceproctor (ML Kit face detection) and
        // records the video-assessment answer on the same camera. Adds the iOS camera + mic
        // usage strings (Info.plist) and the Android runtime perms. Cross-platform: the same
        // plugin covers iOS and Android. Autolinks the ML Kit pod/gradle via the face-detector
        // package — no extra plugin needed. Code scanner disabled (expo-camera handles QR).
        'react-native-vision-camera',
        {
          cameraPermissionText:
            'Allow $(PRODUCT_NAME) to use the camera to record your answer and verify you during a proctored assessment.',
          enableMicrophonePermission: true,
          microphonePermissionText:
            'Allow $(PRODUCT_NAME) to use the microphone to record your spoken answer.',
          enableCodeScanner: false,
        },
      ],
      // Pins Android ABIs to arm64-v8a on every prebuild (smaller/faster builds;
      // no need to pass -PreactNativeArchitectures by hand). See plugins/withAbiFilter.js.
      './plugins/withAbiFilter',
      // Re-applies Android release signing on every prebuild (creds come from
      // Gradle properties; safe/no-op for debug builds). See LOCAL_BUILD.md.
      './plugins/withReleaseSigning',
      // Blocks Android split-screen / multi-window (android:resizeableActivity=false) so a
      // "Force Full Screen" proctored test can't run alongside another app. App-wide + permanent
      // for the binary; the in-app SPLIT_SCREEN_DETECTED handler is the backstop. iOS equivalent
      // is UIRequiresFullScreen below. See plugins/withForceFullscreen.js.
      './plugins/withForceFullscreen',
      // Adds exam-guard Android permissions, Device Admin receiver, and
      // copies device_admin.xml — survives every expo prebuild.
      // ⛔ TEMPORARILY DISABLED: the react-native-exam-guard package ships NO android/
      // native code, so withExamGuard wires a Gradle project pointing at a missing folder
      // → "Could not resolve project :react-native-exam-guard" fails the whole Android
      // build. Re-enable once the coding-assessment module owner adds exam-guard's Android
      // implementation. (Owned by that module — see TODO.md → Coding assessment.)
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
      // Links the UIKit features ported from the legacy iOS student app (today:
      // course registration). Their source of truth is nativefeatures/ios/<feature>/
      // because ios/ is regenerated by every prebuild — the plugin copies each feature
      // into ios/<PodName>/, injects a local pod, merges its asset catalog into the
      // app's Images.xcassets and registers its fonts. iOS-only; Android is not ported.
      // See nativefeatures/README.md and plugins/withNativeFeatures.js.
      './plugins/withNativeFeatures',
      // Per-platform marketing version: Expo's top-level `version` is shared across iOS + Android,
      // so this overrides each platform independently on prebuild (iOS CFBundleShortVersionString /
      // Android build.gradle versionName) from native.ios.version / native.android.version.
      [
        './plugins/withPlatformVersions',
        { ios: native.ios.version, android: native.android.version },
      ],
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
      // Is the ML Kit face detector in THIS native binary? FACE_PROCTOR=0 (iOS simulator
      // builds) drops the pod in react-native.config.js — @core/faceproctor reads this to
      // pick its no-op camera instead, so it never calls a frame-processor plugin that
      // isn't linked. Baked at prebuild, so the JS flag always matches the binary.
      faceProctorEnabled: process.env.FACE_PROCTOR !== '0',
      eas: { projectId: process.env.EAS_PROJECT_ID ?? '' },
      // iOS App Store numeric id (per brand) — used only to build the force-update store link.
      // Surfaced to runtime via expo-constants (Constants.expoConfig.extra.appStoreId).
      appStoreId: native.ios.appStoreId,
      // Freshworks (Freshdesk/Freshchat) is NOT wired through .env anymore — it's
      // committed source: @core/config/environments (domain/apiKey/script src) +
      // the brand flavor config (widget id).
    },
  };
};
