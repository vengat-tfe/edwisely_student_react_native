# Exam Guard — Handoff & Usage Guide (`react-native-exam-guard`)

Everything a developer needs to understand, wire, and use the exam-lockdown library
in this app. Self-contained — read top to bottom.

> TL;DR: it's a **vendored native library** at `library/react-native-exam-guard`, pulled in
> as a `file:` dependency and **autolinked** (no manual native wiring). Use
> `runPreFlightCheck()` to gate entry, then wrap the exam UI in `<ExamSessionGuard>`.

---

## 1. What it does — and how that differs on Android vs iOS

It hardens a screen into a proctored "exam mode": block leaks, lock the app down, and
detect cheating attempts. It has **three parts**:

| Part                                       | Purpose                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Pre-flight check** (`runPreFlightCheck`) | Before the exam, verify the device is in a safe state (no USB debugging, secure lock set, kiosk permission granted, no AI apps running, no VPN/mock-location, etc.). Returns a pass/fail + a list of failures with fix instructions. |
| **Session guard** (`<ExamSessionGuard>`)   | While the exam is on screen: engages screenshot-blocking + kiosk lockdown, and continuously monitors for violations (app backgrounded, AI app opened, screen recording, etc.).                                                       |
| **Grant helper** (`requestExamAdmin`)      | Trigger the OS permission needed for kiosk lockdown.                                                                                                                                                                                 |

### Platform capabilities (they are NOT symmetric)

| Capability                                                                      | Android                                                                                              | iOS                                                                                               |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Block screenshots / recording                                                   | ✅ `FLAG_SECURE` (screen goes black in captures)                                                     | ✅ app content hosted in a secure text field's container → captures black (⚠️ undocumented)       |
| Kiosk / app lock                                                                | ✅ **Lock-Task (screen pinning) via Device Admin** — the app pins to the screen                      | ⚠️ **Guided Access** — user-enabled (Settings + triple-click); the OS has no app-triggerable lock |
| Grant the lockdown permission                                                   | ✅ **programmatic** — `requestExamAdmin()` fires the system "Activate device admin" dialog (one tap) | ❌ **not possible** — Guided Access is manual; app can only _instruct_ + _check_                  |
| Check lockdown permission                                                       | ✅ `isDeviceAdminActive`                                                                             | ✅ `isGuidedAccessEnabled` (true once a Guided Access **session is active**)                      |
| Detect USB debug / dev options / ADB                                            | ✅                                                                                                   | n/a                                                                                               |
| Detect VPN / mock location / app cloners / OEM assistant keys / running AI apps | ✅                                                                                                   | partial (VPN, screen recording, etc.)                                                             |

**Bottom line:** on **Android** the whole flow is programmatic (grant → kiosk → FLAG*SECURE).
On **iOS** the lockdown itself is **Guided Access**, which the \_user* enables — the library can
only detect its state and show instructions. Same pre-flight _concept_, asymmetric _grant_.

---

## 2. Where it lives in this project (folder layout)

The **full** library is vendored inside the repo (not from npm registry):

```
library/react-native-exam-guard/
├─ src/                     TypeScript source
│  ├─ index.ts              ← the PUBLIC API (what you import)
│  ├─ ExamSessionGuard.tsx  the guard component
│  ├─ context/ExamContext.tsx   useExamSession hook + provider
│  ├─ ViolationBanner.tsx
│  ├─ guards/…              individual monitors (AppMonitor, ScreenLock, Kiosk, …)
│  └─ utils/
│     ├─ PreFlightCheck.ts      runPreFlightCheck() — all device checks
│     └─ requestExamAdmin.ts    requestExamAdmin() — the cross-platform grant seam
├─ dist/                    ← BUILT output the app actually consumes
│  ├─ index.js              bundled by esbuild from src/index.ts
│  └─ index.d.ts            HAND-MAINTAINED type declarations
├─ android/
│  ├─ build.gradle          aligned to this app: compileSdk 35, react-android 0.76.9
│  └─ src/main/
│     ├─ AndroidManifest.xml    permissions + Device Admin <receiver> (auto-merges into the app)
│     ├─ java/com/examguard/    ExamGuardModule / ExamGuardPackage / ExamGuardAdminReceiver
│     └─ res/xml/device_admin.xml
├─ ios/                     native .h/.mm + IOSPreflightAdditions
├─ react-native-exam-guard.podspec   iOS autolink
├─ app.plugin.js + plugin/  iOS-only Expo config plugin (Info.plist keys)
└─ package.json             name: react-native-exam-guard, main: dist/index.js
```

Key facts:

- The app imports from the package name `react-native-exam-guard`, which resolves to
  **`dist/index.js` + `dist/index.d.ts`** (NOT `src/`).
- `src/` is **not** type-checked by the app — `tsconfig.json` excludes `"library"`.
- ⚠️ **Path must be space-free** (`library/…`). The old copy lived under `Safe Exam App/` — the
  space broke Gradle/CocoaPods/autolinking, which is why it was moved.

---

## 3. How it's wired into the app (npm + autolinking — no manual linking)

```
package.json  "react-native-exam-guard": "file:./library/react-native-exam-guard"
      │  npm install
      ▼
node_modules/react-native-exam-guard   (junction → library/react-native-exam-guard)
      │  React Native / Expo autolinking scans node_modules for android/ + a podspec
      ▼
Android:  ExamGuardPackage auto-registered in
          android/app/build/generated/autolinking/.../PackageList.java
          + the library's AndroidManifest.xml MERGES its permissions + Device Admin
          receiver into the app's manifest (no app-side manifest edits)
iOS:      the podspec autolinks the native pod; Info.plist keys come from app.config.ts
          (NSFaceIDUsageDescription) + the library's iOS config plugin
```

- Everything under `android/` and `ios/` is **generated by `expo prebuild`** (CNG) — never
  hand-edit it; it's wiped on the next `prebuild --clean`.
- ⛔ **`plugins/withExamGuard.js` stays DISABLED.** It's an old _manual_ linker (edits
  `settings.gradle` / `MainApplication`). Autolinking already does this — enabling both =
  **double registration of `ExamGuardPackage` → build error.**

What this project already set up for it (`app.config.ts`):

- `ios.infoPlist.NSFaceIDUsageDescription` (pre-flight biometric/lock check on iOS)
- `expo-build-properties` → Android `targetSdkVersion: 35`
- (Firebase's `useFrameworks: 'static'` — the exam-guard pod builds fine under it)

---

## 4. Public API (import from `'react-native-exam-guard'`)

> **Capture-block without an exam:** `setScreenCaptureBlocked(true/false)` engages only the
> secure-window switch — for screens that mustn't be screenshotted but aren't exams (the
> case-study chat uses it, focus-scoped). Don't wrap such screens in `<ExamSessionGuard>`: its
> screen guard also swallows the Android hardware back button. Captures come out **black on both
> platforms**: Android via `FLAG_SECURE`; iOS via the secure-container technique in the
> "Local deviations" list below (read its "Don't repeat" note before changing it).

```ts
import {
  runPreFlightCheck, // () => Promise<{ passed: boolean; failures: PreFlightFailure[] }>
  requestExamAdmin, // () => void   — Android: Device Admin dialog; iOS: no-op
  ExamSessionGuard, // <ExamSessionGuard examId candidateId config?>{children}</…>
  useExamSession, // () => { violations: Violation[]; … }  (inside the guard)
  ViolationBanner, // optional live-alert UI component
  onGuidedAccessChange, // iOS: subscribe to Guided Access SESSION start/end (instant, no polling)
  violationBus, // advanced: subscribe to violations directly
  setScreenCaptureBlocked, // (blocked) => void — capture-block ONLY (no kiosk / back-lock / monitors)
} from 'react-native-exam-guard';

import type {
  PreFlightFailure, // { code, message, instruction }
  PreFlightResult, // { passed, failures }
  ExamGuardConfig, // guard options (below)
  Violation,
  ViolationReport,
  LockdownLostReason,
} from 'react-native-exam-guard';
```

`ExamGuardConfig` (all optional):

```ts
{
  blockedApps?: string[];            // extra suspicious package ids
  blockedDomains?: string[];         // extra suspicious domains
  allowBriefBackground?: boolean;    // tolerate a short backgrounding
  backgroundGracePeriodMs?: number;
  autoSubmitOnViolations?: number;   // force-submit after N violations
  onViolation?: (v: Violation) => void;
  onForceSubmit?: (r: ViolationReport) => void;
  // The lockdown stopped being in force mid-exam. Fires ONCE per episode.
  onLockdownLost?: (reason: LockdownLostReason) => void;   // 'UNPINNED' | 'DEVICE_ADMIN_OFF' | 'GUIDED_ACCESS_OFF'
  onLockdownRestored?: () => void;                          // back in force → drop blocking UI
  isExamEnding?: () => boolean;                             // true while submitting → skip re-pinning
  disableKiosk?: boolean;                                   // open-book: no pinning (screenshot-block still on)
  expectedSignatureHashes?: string[];                       // Android APK-tamper check (IntegrityGuard)
  autoRejectIncomingCalls?: boolean;                        // Android: auto-reject calls (needs screening role)
}
```

### Detection catalogue (upstream sync — 2026-07)

Beyond the app-lock + screenshot-block, `<ExamSessionGuard>` runs a set of detection guards
that raise `ViolationType`s through `onViolation`. The July upstream sync added:

- **`IntegrityGuard`** → `EMULATOR_DETECTED` (virtual device) and `APP_INTEGRITY_COMPROMISED`
  (installed APK's signing cert matches none of `expectedSignatureHashes` — pass your **release**
  cert's SHA-256, from `ExamGuardNative.getAppSignatureHashes()`, or the check is a no-op).
- **`CallDetectionGuard`** → `VOIP_CALL_DETECTED` (WhatsApp/Zoom/etc.) and, with the Android
  call-screening role granted, auto-rejects incoming cellular calls (`autoRejectIncomingCalls`,
  default true) reporting them as `PHONE_CALL_DETECTED`. Needs the new
  `ExamGuardCallScreeningService` + `READ_PHONE_STATE` (both in the manifest additions).
- **`SystemStateGuard`** → `PHYSICAL_KEYBOARD_DETECTED`, `WIFI_DISABLED_DURING_EXAM`.
- **Pre-flight** gained `CALL_IN_PROGRESS`, `EMULATOR_DETECTED`, `APP_INTEGRITY_COMPROMISED`,
  `DND_ACCESS_MISSING`, `CALL_SCREENING_ROLE_MISSING` failures. `runPreFlightCheck` now takes an
  optional `{ expectedSignatureHashes }`. ⚠️ These new failures can BLOCK exam entry until the
  student grants the role / DND access — surface each failure's `instruction`.

The objective flow maps all of these to `warningIssued` in `VIOLATION_PROCTOR` (no dedicated
`proctoring_events` catalog code), so they're logged but don't drive the tab-switch threshold.

⚠️ **This sync includes NATIVE changes** (new `ExamGuardCallScreeningService.java`, updated
`ExamGuardModule.java` / manifest / `ExamGuardNative.mm`), so it needs
`npx expo prebuild --clean` + a full rebuild — a Metro reload is NOT enough. Our student-app
additions (`KioskGuard` re-assert / `disableKiosk` / `onLockdownLost*` / `isExamEnding`,
`requestExamAdmin`, `KIOSK_DISABLED`) were preserved through the merge.

### Lockdown is re-asserted, not just engaged once

Engaging on mount isn't enough: a student can leave screen-pinning (Android: hold
Back+Recents) or end Guided Access (iOS) and the exam would stay unlocked for the rest of the
attempt. `KioskGuard` re-checks every 500 ms **and** the moment the app returns to the
foreground (the "unpin → leave → come back" case), then reacts by platform:

| Situation                                     | `reason`            | What happens                                                                                      |
| --------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| Android, unpinned, Device Admin still granted | `UNPINNED`          | **Re-pins automatically.** Informational — don't block the UI.                                    |
| Android, Device Admin revoked                 | `DEVICE_ADMIN_OFF`  | Cannot re-pin. App should BLOCK the exam and offer `requestExamAdmin()` (system grant dialog).    |
| iOS, Guided Access ended                      | `GUIDED_ACCESS_OFF` | ⚠️ No API can restart it — app should BLOCK the exam and INSTRUCT (triple-click the side button). |

> ⚠️ **Re-pinning is NOT silent unless the app is Device OWNER.** With plain Device Admin,
> `startLockTask()` raises the system _"Screen pinning → Got it"_ prompt; the pin only applies
> when the student confirms. If that prompt is raised as the test auto-submits, they can confirm
> it **after** the app has navigated away — pinning them on the results screen. That's why the
> host app must supply **`isExamEnding`**: the guard then skips re-pinning while the exam is
> finishing. `stop()` additionally verifies the unpin actually took effect and retries for up to 2s (the
> native exit is fire-and-forget and is silently dropped if the activity is momentarily
> unavailable during the navigation away).
> Truly silent pinning needs `setLockTaskPackages()`, which requires Device Owner provisioning
> (factory-reset QR/NFC/adb) — not possible on a student's personal device.

Every loss also raises a `KIOSK_DISABLED` violation (severity `critical`, `metadata.reason`),
so it flows through `onViolation` / the proctoring log like any other detection. Both the
objective and subjective exam screens implement this: a blocking, non-dismissable overlay that
clears itself on `onLockdownRestored`.

---

## 5. How to USE it in a screen (the pattern this app follows)

There are two touch points: a **pre-exam/instructions screen** (the gate) and the **exam
screen** (the guard). Live examples: `src/modules/coding-assessment/screens/`.

### 5a. Pre-exam screen — gate entry with the pre-flight check

Run `runPreFlightCheck()` on the "Start" tap. If it fails, show the failures + let the user
fix them (Android Device-Admin has a one-tap grant; everything else is an instruction), then
re-check. Only enter the exam when it passes.

```tsx
import { runPreFlightCheck, requestExamAdmin } from 'react-native-exam-guard';
import type { PreFlightFailure } from 'react-native-exam-guard';

const [failures, setFailures] = useState<PreFlightFailure[]>([]);
const [checking, setChecking] = useState(false);

const handleStart = async () => {
  setChecking(true);
  try {
    const result = await runPreFlightCheck();   // library skips USB/ADB checks in __DEV__ only
    if (result.passed) navigation.navigate('ExamScreen', { … });
    else setFailures(result.failures);          // show the modal
  } finally {
    setChecking(false);
  }
};

// In the failure modal, for a grantable failure fire the grant, then let the user "Retry":
{failures.map((f) => (
  <View key={f.code}>
    <Text>{f.message}</Text>
    <Text>{f.instruction}</Text>
    {f.code === 'DEVICE_ADMIN_OFF' && (
      <Button title="Grant Device Admin" onPress={requestExamAdmin} />   // Android grant dialog
    )}
  </View>
))}
<Button title="Retry check" onPress={handleStart} />
```

- **Android** `DEVICE_ADMIN_OFF` → "Grant Device Admin" → `requestExamAdmin()` → Activate → Retry.
- **iOS** `GUIDED_ACCESS_OFF` → show `f.instruction` → user enables Guided Access + triple-clicks
  → Retry (re-checks `isGuidedAccessEnabled`).

### 5b. Exam screen — wrap the content in the guard

Wrapping the exam UI in `<ExamSessionGuard>` engages FLAG_SECURE + kiosk **on mount** and stops
them **on unmount** (after submit). Read violations with `useExamSession()`.

```tsx
import { ExamSessionGuard, useExamSession } from 'react-native-exam-guard';

export function ExamScreen() {
  return (
    <ExamSessionGuard examId={id} candidateId={String(userId)} config={{}}>
      <ExamBody /> {/* your questions / editor */}
    </ExamSessionGuard>
  );
}

function ExamBody() {
  const { violations } = useExamSession(); // must be INSIDE the guard
  // …render; react to violations if you want (e.g. warn / auto-submit)
}
```

That's the whole integration — the guard handles the native lockdown itself.

---

## 6. How to change / compile it

Match the build step to what you changed:

| You changed…                                                                        | To apply it                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App JS/TS** (a screen using the API)                                              | Metro reload (`r`) — no rebuild                                                                                                                                                                                                                                                                                                                                  |
| **The library's `src/`**                                                            | Rebuild `dist`: `cd library/react-native-exam-guard && npx esbuild src/index.ts --bundle --outfile=dist/index.js --format=cjs --platform=neutral --target=es2017 --jsx=transform --external:react --external:react-native --sourcemap` — then **manually add the export to `dist/index.d.ts`** (it's hand-maintained, esbuild doesn't emit types). Metro reload. |
| **The library's `android/` or `ios/` native code, the manifest, or `build.gradle`** | Native change → `npx expo prebuild --clean` + rebuild (`npm run android` / Android Studio; iOS = macOS + Xcode)                                                                                                                                                                                                                                                  |
| **Adding/removing the library, `app.config.ts`, plugins, targetSdk**                | `npx expo prebuild --clean` + rebuild                                                                                                                                                                                                                                                                                                                            |

**Verify a native (re)build wired it up:**

```bash
# ExamGuardPackage autolinked:
grep ExamGuardPackage android/app/build/generated/autolinking/**/PackageList.java
# permissions + receiver merged:
grep -E "PACKAGE_USAGE_STATS|ExamGuardAdminReceiver" \
  android/app/build/intermediates/**/merged*debug*/AndroidManifest.xml
# on-device kiosk/secure (while an exam screen is mounted):
adb shell dumpsys window   | grep -i SECURE
adb shell dumpsys activity | grep mLockTaskModeState   # → PINNED
```

**iOS note:** `prebuild` / `pod install` / building for iOS must run on **macOS + Xcode**
(`expo prebuild` on Windows only does Android). The iOS side autolinks the same way; the only
manual bit is `NSFaceIDUsageDescription` in `app.config.ts`.

---

## 7. First-time integration (if you ever re-vendor from a reference copy)

1. Copy the full library folder to **`library/react-native-exam-guard`** (space-free), excluding
   its `node_modules`/`build`.
2. Align `android/build.gradle` to this app: `compileSdk 35`, `compileOnly react-android:0.76.9`.
3. `package.json` → `"react-native-exam-guard": "file:./library/react-native-exam-guard"`.
4. `tsconfig.json` → add `"library"` to `exclude`.
5. `app.config.ts` → add `NSFaceIDUsageDescription`; keep `plugins/withExamGuard.js` **out** of the
   `plugins` array.
6. `npm install` → `npx expo prebuild --clean` → build (§6 verify).
7. Wire the two screens (§5).

---

## 8. Gotchas (the ones that actually bite)

- **Don't enable `plugins/withExamGuard.js`** → double-registration build failure. Autolinking owns it.
- **Don't hand-edit `android/`/`ios/`** → regenerated by prebuild. Native config lives in the library
  or `app.config.ts`.
- **`dist/` is what ships**, not `src/`. After editing `src/`, rebuild `dist/index.js` **and** update
  the hand-maintained `dist/index.d.ts`, or the app won't see the change / its types.
- **Pre-flight runs in dev too** — the library relaxes only USB/dev-options/ADB checks in `__DEV__`
  (`isDevBuild`); every real check (secure lock, Device Admin, AI apps…) still runs. So a dev build
  will legitimately prompt for Device Admin.
- **iOS lockdown is user-driven** (Guided Access) — never assume it's programmatic.
- **iOS can't see the Guided Access TOGGLE.** `isGuidedAccessEnabled` / `isGuidedAccessActive` /
  `onGuidedAccessChange` all report whether a **session is running**, not whether
  _Settings → Accessibility → Guided Access_ is switched on; "on but not started" is
  indistinguishable from "off". There is no API, notification or entitlement for that toggle
  (`UIAccessibilityRequestGuidedAccessSession` is MDM/supervised-only), and the private
  `App-Prefs:` deep links are an App Store rejection risk. So never show the student a
  "Guided Access is ON/OFF in Settings" status — say "not started" and let them start it.
- **Store review:** Device Admin + `PACKAGE_USAGE_STATS` (Android) and monitoring APIs (iOS) are
  _sensitive_ — need a privacy policy + disclosure. Do **not** add `QUERY_ALL_PACKAGES` without Play's
  declaration. Guided Access via instructions is Apple-acceptable.
- Keep this library in sync with its **reference copy** (`SafeExamGuard/TestingSafeExamCAV/library/…`)
  and, long-term, the canonical repo — so the vendored copies don't diverge.

### ⚠️ Local deviations to PRESERVE on the next upstream sync

A wholesale folder copy silently reverts these. Additions are easy to spot in a merge; the
**suppression list is a deletion of behaviour**, so nothing fails to tell you it came back.

- **`setScreenCaptureBlocked`** (`src/utils/screenCapture.ts`, exported from `src/index.ts`, typed in
  `dist/index.d.ts`) — capture-block with no kiosk / back-lock / monitors (case-study chat, CS-25).
- **iOS `enableSecureWindow` rewrite** (`ios/ExamGuardNative.mm`, 2026-10) — upstream only added an
  unattached secure `UITextField`, which let screenshots through. Ours takes the secure field's
  private content container (`_UITextLayoutCanvasView` on iOS 15+; still present in iOS 27 —
  checked in the iOS 27 runtime's UIKit), installs it as a real SUBVIEW of the app window's
  `rootViewController.view`, and moves the root's content views inside it (re-checked on every
  enable, since RN can re-attach its surface view). `secureTextEntry` on/off then switches
  protection → screenshots/recordings black, like Android. Process-wide statics; the app
  delegate's window (never a dev overlay window). Bails out harmlessly if the container class isn't
  found. Native → `prebuild --clean` + rebuild; verify on each major iOS on a real device.

**Don't repeat (tried 2026-10-06, reverted):** making iOS screenshots black by moving the **key
window's layer** inside a secure `UITextField`'s canvas (the ScreenProtectorKit technique) DOES
blank screenshots — but UIKit derives `subviews` from the layer tree, so with the field added as a
subview of that same window the hierarchy becomes a CYCLE (window → field → canvas → window …).
Anything that walks the views recurses forever: `react-native-keyboard-controller`'s
`UIView.findFirstResponder()` stack-overflowed (`EXC_BAD_ACCESS code=2`) the moment the keyboard
opened. Any future attempt must protect a CONTENT view (e.g. re-parent the RN root view into the
secure canvas view as a real subview) — never the window's own layer — and be device-tested with
the keyboard, modals and navigation before shipping.

- Our student-app additions: `KioskGuard` re-assert / `disableKiosk` / `onLockdownLost*` /
  `isExamEnding`, `requestExamAdmin`, `KIOSK_DISABLED` (preserved through the July 2026 sync).
- **`SUPPRESSED_VIOLATIONS` in `src/utils/ViolationEventBus.ts`** — violations still DETECTED by
  their guard but deliberately not dispatched: no `violationLog` entry, no listener call, so they
  reach no screen, no banner, no proctoring log and no report total. Suppressed at the bus
  because that's the one chokepoint all four exam flows read from (objective/adaptive/subjective
  via `config.onViolation`, coding via the `violations` array), and because it keeps that array
  clean — the coding screen only reacts to its LAST element, so a detection repeating every few
  seconds can mask a real violation arriving in the same batch.
  Currently suppressed: **`HOTSPOT_SHARING_DETECTED`** (weak circumstantial evidence, gates
  nothing, and the 3s poll re-raises it for as long as hotspot is on — one student who left it
  enabled would otherwise generate a MEDIUM warning every few seconds for the whole exam).
  To re-enable a detection, remove its entry — the detection code itself was never touched.
  Remember: editing the library `src/` means rebuilding `dist/index.js` (`npm run build` inside
  the library). This change needs no `.d.ts` edit and no native rebuild, since nothing new is
  exported and no native code changed.
