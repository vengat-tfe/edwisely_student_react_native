# `@core/faceproctor` — cross-platform face proctoring

A **separate, reusable** seam for camera-based malpractice detection during an assessment.
It is **not** part of `react-native-exam-guard` (that library owns lockdown / screenshot-block /
environment monitoring). This one watches the front camera with **Google ML Kit face detection**
and raises debounced integrity events. Any module can drop it in.

> ⚠️ **Cross-platform by design.** ML Kit face detection + VisionCamera recording run identically
> on **iOS and Android** — every event fires on both. The only platform branch is the OS
> permission prompt, handled inside `<FaceProctorCamera>`.

## What it detects

| Event code                                | Meaning                                           | Flag?              |
| ----------------------------------------- | ------------------------------------------------- | ------------------ |
| `noFace`                                  | 0 faces sustained — student left / camera covered | ✅                 |
| `multipleFaces`                           | ≥2 faces sustained — another person in frame      | ✅                 |
| `lookingAway`                             | primary face turned away (yaw/pitch) — **opt-in** | ✅                 |
| `cameraUnavailable`                       | no permission / no device                         | ✅                 |
| `faceReturned`                            | a single face is back after a `noFace` episode    | ➖ (UI-clear)      |
| `monitoringStarted` / `monitoringStopped` | lifecycle markers                                 | ➖ (never flagged) |

Debounced with per-condition **sustain** + **cooldown** so a face clipping the frame edge for one
frame doesn't spam violations. The decision logic is a **pure engine** (`engine.ts`) — unit-tested,
no native deps, so it behaves the same everywhere.

## Use it in a screen

```tsx
import { FaceProctorCamera, useProctorLog } from '@core/faceproctor';

const log = useProctorLog((event) => {
  // OPTIONAL: forward to your backend proctoring log here.
  // (kept out of @core — the seam is backend-agnostic; @core can't import @modules)
});

<View style={{ flex: 1 }}>
  <FaceProctorCamera
    active={isFocused} // monitor only while the exam screen is up
    recording={stage === 'recording'} // OPTIONAL: record the answer on the SAME camera
    onEvent={log.onEvent}
    onRecordingFinished={(video) => upload(video.path, video.duration)}
    config={{ detectGaze: true }} // optional tuning (sustain/cooldown/gaze/sample rate)
  />
  {log.banner ? <Warning text={log.banner} /> : null}
</View>;
```

- `active` gates detection (wire to screen focus / app foreground).
- `recording` is optional — a module that only wants monitoring omits it. One VisionCamera can
  record **and** run detection, so you never need two camera instances.
- `onEvent` gets the debounced events; map them to your API. `useProctorLog` also gives you
  `counts`, `flagged`, and a ready `banner` string for a live indicator.

## Native deps + rebuild (IMPORTANT)

Installed in the app (not authored here):
`react-native-vision-camera@4.7.3`, `react-native-vision-camera-face-detector@1.10.1`,
`react-native-worklets-core@1.6.3`.

Wired in:

- **`babel.config.js`** — `react-native-worklets-core/plugin` (before reanimated's plugin, which
  stays last).
- **`app.config.ts`** — the `react-native-vision-camera` config plugin (iOS camera+mic usage
  strings) + Android `CAMERA`/`RECORD_AUDIO`. ML Kit's pod/gradle autolink via the face-detector
  package — no extra plugin.
- **`app.config.ts` → `expo-build-properties`** — `android.minSdkVersion 26` and
  `ios.deploymentTarget 15.5`. BOTH are required by the face detector: its Android manifest
  declares `minSdk 26` (Expo's default 24 fails the manifest merger) and GoogleMLKit/FaceDetection
  needs iOS ≥ 15.5 (Expo's default 15.1 fails `pod install`). minSdk 26 drops Android 7.0/7.1.

Adding these is a **native change** → after `npm install` run:

```bash
npx expo prebuild --clean
npx expo run:ios   # or run:android
```

A JS/TS-only edit to this seam afterwards is just a Metro reload.

### ⚠️ iOS: two build paths — device (real) vs simulator (stubbed)

ALWAYS use the npm scripts. Each re-runs `pod install`, which is REQUIRED because the two paths have
different pod graphs — running the wrong one leaves the wrong pods installed:

```bash
npm run ios          # = ios:sim (plain `expo run:ios` targets a simulator anyway)
npm run ios:sim      # iOS simulator — face detection STUBBED (FACE_PROCTOR=0)
npm run ios:device   # physical iPhone — REAL ML Kit face detection
```

⚠️ `ios:device` reinstalls the pods WITH ML Kit, and `expo run:ios --device` lists **simulators
alongside real devices** in its picker. Picking a simulator there always fails with the destination
error below — that combination is impossible by construction, not a bug. Plug the iPhone in first,
or use `ios:sim`.

Plain `npx expo run:ios` against a simulator fails on Apple Silicon with a misleading error:

```
xcodebuild: error: Unable to find a destination matching the provided destination specifier
```

The simulator exists and CoreSimulator is fine. The real cause: the ML Kit pods (`GoogleMLKit`,
`MLKitCommon`, `MLKitVision`, `MLKitFaceDetection`, `MLImage`) ship as fat `.framework`s whose only
simulator slice is **x86_64** — a fat Mach-O cannot hold arm64-device and arm64-simulator at once
(same cputype; that limitation is exactly why `.xcframework` exists). So each ML Kit podspec sets
`EXCLUDED_ARCHS[sdk=iphonesimulator*] = arm64`, CocoaPods propagates it into the app's aggregate
xcconfig, and since modern runtimes only ship **arm64** simulators, no destination qualifies and
xcodebuild filters them all out. (Diagnostic: a pod scheme with no ML Kit dependency — e.g.
`DoubleConversion` — still lists every simulator.)

Stripping `EXCLUDED_ARCHS` in a Podfile `post_install` does **not** fix it: the build then gets past
destination resolution and fails at LINK time instead, because there is no arm64-simulator code in
those binaries to link.

**How `ios:sim` works.** `FACE_PROCTOR=0` drives one flag through three places:

| Where                     | Effect                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| `react-native.config.js`  | drops the face-detector pod on iOS → no ML Kit → no `EXCLUDED_ARCHS` |
| `app.config.ts` → `extra` | bakes `faceProctorEnabled: false` into the binary's Expo config      |
| `index.ts` (this seam)    | serves `FaceProctorCamera.stub` instead of the real camera           |

The stub reports `onUnavailable()`, which every consumer ALREADY handles for a denied/absent camera
(`SystemCheck` fails the 'face' readiness check; `RecordCamera` logs `cameraUnavailable`). No screen
needs a simulator branch. The swap happens at the module boundary because the real component calls
`useFaceDetector()` during render — that throws when the plugin isn't linked, and a hook can't be
guarded inline.

**The simulator still has no camera**, so `useCameraDevice('front')` returns nothing: face detection
and answer recording can never be exercised there, stub or not. `ios:sim` exists so the REST of the
app is workable on iOS; proctoring itself must be tested on a physical device. Android emulators can
fake a webcam, which is why Android appears to "work" — that is still not a real proctoring test.

⚠️ Android always keeps the face detector: `react-native.config.js` only ever touches
`platforms.ios`.

## Reconcile the backend event codes (TODO)

The consumer maps a `ProctorEventCode` to its backend proctoring log. In `videoassessment`
(`components/RecordCamera.tsx`) the mapping uses best-guess `action` strings resolved to a
`proctoring_event_id` via `getTest.proctoring_events`. Once a live `getTest` is captured, align
those strings with the real 21-event vocabulary so camera violations resolve to the correct ids
(an unknown code logs with a **null** id — recorded but not flag-counted).

## Not covered here

- **Identity match (`diff_face`)** — ML Kit does detection, not recognition. Same-person
  verification should reuse the backend face-descriptor pipeline (`registered_features` /
  `uploadFacialFeaturesV2`) server-side; on-device embeddings won't match the stored face-api
  descriptors. This seam intentionally stops at presence/count/pose.
