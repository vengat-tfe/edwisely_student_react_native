# react-native-exam-guard

A mobile exam security library for React Native (Android + iOS) that prevents AI cheating,
blocks screenshots, enforces kiosk-mode lockdown, and monitors violations in real time
during an exam session.

## Which folder is what

```
react-native-exam-guard/
  dist/              <- JS entry point consumers actually import (single bundled file)
    index.js            compiled from src/, this is what "main" in package.json points to
    index.js.map
    index.d.ts          hand-maintained type declarations for the same public API
  android/            <- native Android module (Java) — one guard's worth of logic per file
    src/main/java/com/examguard/
      ExamGuardModule.java        the native module (USB/ADB checks, kiosk mode, etc.)
      ExamGuardPackage.java       registers the module with React Native
      ExamGuardAdminReceiver.java Device Admin receiver, needed for kiosk lockdown
    AndroidManifest.additions.xml   permissions + receiver you must copy into your app
  ios/                <- native iOS module (Obj-C++)
    ExamGuardNative.mm/.h        the native module (screenshot/recording detection, etc.)
  src/                <- TypeScript source `dist/index.js` is built from (maintainers only)
    guards/             one file per guard (11 total) — see "Guards" below
    context/, utils/     React context/hook + the violation event bus
  react-native-exam-guard.podspec   iOS CocoaPods spec (autolinked)
  package.json
```

**You only need to touch three things to integrate this: `dist/`, `android/`, and `ios/`.**
`import { ExamSessionGuard } from 'react-native-exam-guard'` resolves to `dist/index.js` —
a single compiled file containing all 11 guards, not 15+ separate source files. `android/`
and `ios/` are pulled in automatically by React Native autolinking (Gradle / CocoaPods)
once you've added the manifest/Podfile entries below — native code can't be merged into
one file the way JS can, since Java and Obj-C++ compile into entirely separate binaries.

`src/` is kept only so the library can still be maintained/extended later. If you ever
change a guard, edit its file under `src/guards/`, then run `npm run build` to regenerate
`dist/index.js`. `dist/index.d.ts` is hand-written (not auto-generated) — if you add or
remove a public export in `src/index.ts`, update `dist/index.d.ts` to match.

## Installation

```bash
npm install github:edwisely-ai/react-native-exam-guard
```

This adds `react-native-exam-guard` to `node_modules`. You still need to complete the
Android and iOS setup steps below — native modules are never wired up by `npm install`
alone.

## Android setup

1. Copy the receiver into your app's `AndroidManifest.xml`, inside `<application>`:

    ```xml
    <receiver
        android:name="com.examguard.ExamGuardAdminReceiver"
        android:permission="android.permission.BIND_DEVICE_ADMIN"
        android:exported="true">
        <meta-data
            android:name="android.app.device_admin"
            android:resource="@xml/device_admin" />
        <intent-filter>
            <action android:name="android.app.action.DEVICE_ADMIN_ENABLED" />
        </intent-filter>
    </receiver>
    ```

2. Add the permissions below (same list as `android/AndroidManifest.additions.xml` in
   this repo — copy that file's contents directly to avoid typos).

3. Copy `node_modules/react-native-exam-guard/android/src/main/res/xml/device_admin.xml`
   to `android/app/src/main/res/xml/device_admin.xml` in your app.

4. Run `npx react-native run-android` (or your usual build) — autolinking registers the
   native module automatically; no manual `MainApplication` edits needed.

## iOS setup

1. Add to your `Podfile`:

    ```ruby
    pod 'react-native-exam-guard', :path => '../node_modules/react-native-exam-guard'
    ```

2. Run `pod install` inside `ios/`.

3. Add the Info.plist keys listed below.

4. Run `npx react-native run-ios` (or open the workspace in Xcode and build).

## Permissions — full list for both platforms

Every permission below maps to a specific guard or feature. Nothing here is
speculative — this list was reconciled directly against what the native code actually
calls, so you're not asking users for access the library doesn't use.

### Android (`AndroidManifest.xml`)

| Permission | Required by | What it's for |
|---|---|---|
| `PACKAGE_USAGE_STATS` | `AppMonitorGuard`, `SystemStateGuard`, `ProcessMonitorGuard` | Reads the foreground app to detect AI apps, overlays, screen-sharing apps, and app cloners. **Not** a normal runtime permission — the user must grant it manually via *Settings → Apps with special access → Usage access* before starting an exam. `runPreFlightCheck()` flags this if missing. |
| `ACCESS_NETWORK_STATE` | `SystemStateGuard.isVpnActive` | Reads active network transports to detect an active VPN connection. Granted automatically at install (normal permission). |
| `EXPAND_STATUS_BAR` | `KioskGuard` (via `collapseNotificationPanel`) | Lets the app collapse the notification shade while in kiosk mode, so a student can't pull it down to reach other apps. Granted automatically at install (normal permission). |
| `BIND_DEVICE_ADMIN` (via the `<receiver>` block above) | `KioskGuard`, `requestDeviceAdmin` | Required for Device Admin, which backs kiosk-mode lockdown (`enterKioskModeWithAdmin`, force-lock). The user must explicitly tap "Activate" on the Device Admin prompt — there's no way to grant this silently. |

Permissions you do **not** need to add, despite older docs/comments in this codebase
implying otherwise: `READ_PHONE_STATE`, `READ_CALL_LOG`, `REORDER_TASKS`,
`FOREGROUND_SERVICE` — none of these gate any implemented feature (no `TelephonyManager`,
no foreground `Service`, no cross-app task reordering exists in the native module). They
were removed from `AndroidManifest.additions.xml` to avoid over-requesting sensitive
permissions for no reason.

### iOS (`Info.plist`)

| Key | Required by | What it's for |
|---|---|---|
| `NSBluetoothAlwaysUsageDescription` | `SystemStateGuard` (via `startBluetoothMonitor` / `CBCentralManager`) | **Required — the app will crash on iOS 13+ without this key** the moment Bluetooth scanning starts, since `CBCentralManager` is instantiated unconditionally by that guard. Example value: `"Used during exams to detect nearby Bluetooth devices that could be used to cheat."` |
| `NSFaceIDUsageDescription` | `isDeviceSecure` (via `LocalAuthentication`) | Recommended, not strictly required — this method only calls `canEvaluatePolicy` (a capability check), which doesn't trigger a Face ID prompt. Apple's App Store review has flagged apps linking `LocalAuthentication` without this key in the past, so add it defensively. Example value: `"Used to confirm your device has a secure lock screen before starting an exam."` |

No other Info.plist keys are needed: microphone/camera checks (`isMicrophoneInUse`,
`isCameraInUse`) only read authorization *status*, they never request access; CallKit call
observation and Guided Access detection require no Info.plist entry at all.

## Usage

```tsx
import React from 'react';
import {
  ExamSessionGuard,
  runPreFlightCheck,
  useExamSession,
} from 'react-native-exam-guard';

// Step 1: Run preflight check before exam
const result = await runPreFlightCheck();
if (!result.passed) {
  // Show failures to student
  console.log(result.failures);
}

// Step 2: Wrap your exam screen
export default function ExamScreen() {
  return (
    <ExamSessionGuard
      examId="exam_123"
      candidateId="student_456"
      config={{
        onViolation: (violation) => {
          // Send to your backend
          console.log(violation.type, violation.severity);
        },
        onForceSubmit: (report) => {
          // Auto-submitted due to violations
          console.log(report.summary);
        },
      }}>
      <YourExamContent />
    </ExamSessionGuard>
  );
}
```

See `ExamScreen.example.tsx` in this repo for a fuller example including
`useExamSession()` and `<ViolationBanner />`.

## Developer-tooling checks are skipped in debug builds

`DevToolsGuard` and `runPreFlightCheck()` both skip the USB-debugging / ADB /
developer-options checks whenever React Native's built-in `__DEV__` flag is `true`
(i.e. any debug build run via `npx react-native run-android` / Metro). This is
automatic — no config or manual toggling needed. It exists so the dev team isn't
blocked by their own USB debugging connection on every single test run. Release
builds (`assembleRelease`, what you ship to students) always have `__DEV__ === false`,
so these checks are always enforced there. No other guard is affected — screenshot
blocking, kiosk mode, AI-app detection, etc. all run the same in debug and release.

## Guards (what's actually running once you mount `<ExamSessionGuard>`)

| Guard | Detects |
|---|---|
| `AppMonitorGuard` | App backgrounding, AI apps in the foreground |
| `ScreenLockGuard` | Back-button presses, screenshots, screen recording (blocks via `FLAG_SECURE` on Android) |
| `ClipboardGuard` | AI-generated text pasted into the exam |
| `NetworkMonitorGuard` | Fetch/XHR calls to known AI API domains (JS-level only — see Known Limitations) |
| `DevToolsGuard` | USB debugging, developer options, ADB connection |
| `AccessibilityGuard` | AI/voice-assistant accessibility services enabled |
| `VoiceAssistantGuard` | Bixby / Google Assistant / Siri / Cortana triggering |
| `CallDetectionGuard` | Incoming/active phone calls (iOS only — see Known Limitations) |
| `SystemStateGuard` | Split-screen, VPN, hotspot, mock location, overlay/screen-sharing/cloner apps |
| `KioskGuard` | Enforces Device-Admin kiosk lockdown, keeps the notification panel collapsed |
| `ProcessMonitorGuard` | AI processes/services running in the background |

## Violation Types

| Type | Severity | Description |
|------|----------|-------------|
| APP_BACKGROUNDED | medium | Student left the exam app |
| SUSPICIOUS_APP_FOREGROUND | critical | Non-exam app brought to foreground |
| AI_APP_DETECTED | critical | Known AI app detected |
| AI_API_CALL_DETECTED | critical | AI API call intercepted |
| SCREENSHOT_TAKEN | high | Screenshot detected |
| SCREEN_RECORD_STARTED | critical | Screen recording started |
| VOICE_ASSISTANT_TRIGGERED | critical | Voice assistant activated |
| PHONE_CALL_DETECTED | high | Phone call during exam (iOS only) |
| SPLIT_SCREEN_DETECTED | critical | Split screen / multi-window mode |
| VPN_DETECTED | high | VPN connection active |
| AI_CLIPBOARD_CONTENT | high | AI content in clipboard |

See `src/types.ts` for the full list of 28 violation types and their default severities.

## Preflight Checks

The `runPreFlightCheck()` function checks:
- USB Debugging enabled
- Developer Options enabled
- ADB connected
- No secure lock screen
- Side key / home button set to Assistant/Gemini (Samsung, Motorola, Pixel, OnePlus)
- AI apps in Quick Settings
- VPN active
- App cloners installed
- Device Admin not granted (Android)
- Guided Access not enabled (iOS)
- Screen currently being recorded (iOS)

## Known Limitations

- **Network monitoring is JS-level only.** `NetworkMonitorGuard` patches `fetch`/`XHR`
  inside this app's JS layer to block calls to AI API domains. There is no native
  VPN-level interception of system-wide traffic — that would require a much larger
  `VpnService` implementation and is not currently built.
- **Phone call detection is iOS-only.** `CallDetectionGuard` relies on
  `startCallMonitor`/`onPhoneCallStateChange`, which is implemented via CallKit on iOS but
  has no Android counterpart yet — the guard silently no-ops on Android.
- **iOS screen-mirroring detection is not implemented.** Screenshot and screen-recording
  detection work on iOS; casting/mirroring detection (`onScreenMirrorDetected`) is not
  wired up on either platform yet.
- **Kiosk mode requires Device Admin (Android) / Guided Access (iOS)** to be granted by
  the user beforehand — `runPreFlightCheck()` flags this if missing.

## License
MIT - Edwisely
