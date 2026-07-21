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
| Block screenshots / recording                                                   | ✅ `FLAG_SECURE` (screen goes black in captures)                                                     | ✅ secure-window + screen-recording detection                                                     |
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

```ts
import {
  runPreFlightCheck, // () => Promise<{ passed: boolean; failures: PreFlightFailure[] }>
  requestExamAdmin, // () => void   — Android: Device Admin dialog; iOS: no-op
  ExamSessionGuard, // <ExamSessionGuard examId candidateId config?>{children}</…>
  useExamSession, // () => { violations: Violation[]; … }  (inside the guard)
  ViolationBanner, // optional live-alert UI component
  violationBus, // advanced: subscribe to violations directly
} from 'react-native-exam-guard';

import type {
  PreFlightFailure, // { code, message, instruction }
  PreFlightResult, // { passed, failures }
  ExamGuardConfig, // guard options (below)
  Violation,
  ViolationReport,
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
}
```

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
- **Store review:** Device Admin + `PACKAGE_USAGE_STATS` (Android) and monitoring APIs (iOS) are
  _sensitive_ — need a privacy policy + disclosure. Do **not** add `QUERY_ALL_PACKAGES` without Play's
  declaration. Guided Access via instructions is Apple-acceptable.
- Keep this library in sync with its **reference copy** (`SafeExamGuard/TestingSafeExamCAV/library/…`)
  and, long-term, the canonical repo — so the vendored copies don't diverge.
