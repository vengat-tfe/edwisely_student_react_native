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

Adding these is a **native change** → after `npm install` run:

```bash
npx expo prebuild --clean
npx expo run:ios   # or run:android
```

A JS/TS-only edit to this seam afterwards is just a Metro reload.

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
