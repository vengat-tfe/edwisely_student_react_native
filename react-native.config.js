// React Native CLI autolinking overrides. Read by the iOS Podfile's `use_native_modules!`
// (via Expo's `react-native-config` command) and by Android's settings.gradle autolinking.
//
// ─────────────────────────────────────────────────────────────────────────────────────
// FACE_PROCTOR=0 → drop `react-native-vision-camera-face-detector` from the iOS build,
// so the app can run on the iOS SIMULATOR.
//
// WHY this is needed (it is NOT a workaround for a bug in our code):
// That package pulls Google's ML Kit pods (GoogleMLKit, MLKitCommon, MLKitVision,
// MLKitFaceDetection, MLImage). Those ship as fat `.framework`s whose ONLY simulator
// slice is x86_64 — a fat Mach-O cannot hold arm64-device and arm64-simulator at once
// (same cputype; that limitation is why `.xcframework` exists). So each ML Kit podspec
// declares `EXCLUDED_ARCHS[sdk=iphonesimulator*] = arm64`, and CocoaPods propagates it
// into our app's aggregate xcconfig. Modern iOS runtimes only ship arm64 simulators, so
// with those pods present NO simulator destination is valid and xcodebuild fails with a
// misleading "Unable to find a destination matching the provided destination specifier".
//
// Dropping the pod removes the exclusion → arm64 simulator destinations come back.
// Face detection is then stubbed in JS: `@core/faceproctor` selects its no-op camera off
// the SAME flag (env.faceProctorEnabled), which reports `onUnavailable()` — the path every
// consumer already handles for a denied/absent camera. Nothing else in the app changes.
//
// ⚠️ PLATFORM: iOS only. Android keeps the face detector in every build (emulators are
// fine there), so `platforms.android` is never touched.
//
// ⚠️ Toggling this changes the POD GRAPH, so `pod install` must re-run when you switch
// between simulator and device builds — the `ios:sim` / `ios:device` npm scripts do that
// for you. See src/core/faceproctor/README.md.
// ─────────────────────────────────────────────────────────────────────────────────────
const faceProctorEnabled = process.env.FACE_PROCTOR !== '0';

module.exports = {
  dependencies: faceProctorEnabled
    ? {}
    : {
        'react-native-vision-camera-face-detector': {
          // `null` = "do not autolink on this platform".
          platforms: { ios: null },
        },
      },
};
