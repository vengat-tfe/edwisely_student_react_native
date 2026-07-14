# Firebase — setup & usage (FCM · Crashlytics · Firestore)

How Firebase is wired in this app, how to set up the Firebase **console** (Android +
iOS), what to add **on our side** after downloading the config files, and how any
module uses messaging / crashlytics / firestore.

> ## 🔒 THE ONE RULE — everyone, every module, every time
>
> **Never import a `@react-native-firebase/*` SDK in a module. Always go through the
> `@core/firebase` seam.** All Firebase access — token, crash reporting, Firestore
> read/write/listen — is defined ONCE in `src/core/firebase` behind typed wrappers.
> Modules call `firebase.<service>.<method>()`; they never touch the SDK.
>
> This is enforced by ESLint (`@react-native-firebase/*` is banned inside
> `src/modules/**`). If the wrapper you need doesn't have a method yet, **extend the
> seam** (see [§6](#6-extending-the-seam-when-a-method-is-missing)) — do NOT reach
> around it or add a second Firestore/messaging call path. There must be exactly one
> implementation of each Firebase concern in the codebase. No duplication.

---

## 1. Architecture at a glance — the seam

```
  a module (src/modules/**)
        │  import { firebase } from '@core/firebase'
        ▼
  @core/firebase  ── typed wrappers (types.ts)  ◄── the ONLY thing modules see
        │
        ├─ messaging.rnfb.ts    →  @react-native-firebase/messaging   (FCM)
        ├─ crashlytics.rnfb.ts  →  @react-native-firebase/crashlytics
        ├─ firestore.rnfb.ts    →  @react-native-firebase/firestore
        └─ auth / analytics / remoteConfig  →  still no-op stubs (not wired yet)
```

Every wrapper **lazy-requires** its native module, so importing the seam never crashes
on a binary that doesn't have Firebase built in yet (before the next prebuild, or a
brand with no Firebase config) — calls degrade to a no-op / null. After the rebuild
they resolve for real.

**Live today:** `messaging`, `crashlytics`, `firestore`.
**Stubs (wire later the same way):** `auth`, `analytics`, `remoteConfig`.

Brand-gated: the native SDKs are only built when the active brand declares `firebase`
in its `native.json` (see [§4](#4-adding-firebase-to-a-new-brand)). A brand without it
prebuilds cleanly and every wrapper is a safe no-op.

---

## 2. Firebase Console setup

You need a Firebase **project** with an **Android app** and an **iOS app** registered,
plus Firestore + Cloud Messaging enabled. Do this once per Firebase project (i.e. per
brand that uses Firebase).

### 2.0 Create / open the project

1. <https://console.firebase.google.com> → **Add project** (or open the existing one).
2. Give it a name (e.g. `Edwisely Student`). Analytics is optional — you can enable it
   later; it's not required for FCM/Firestore/Crashlytics.

### 2.1 Register the **Android** app

1. Project Overview → **Add app** → **Android**.
2. **Android package name** — must EXACTLY match `native.json` → `android.package`:
   **`com.edwisely_ai.student`** (edwisely brand). A mismatch = the app won't find its
   config at runtime.
3. App nickname — optional.
4. **Debug signing certificate SHA-1** — optional for FCM + Firestore. Only required for
   Google Sign-In, Phone Auth, or Dynamic Links. Add it later under
   Project Settings → Your apps if you need those.
5. **Download `google-services.json`.**
6. ⛔ **Ignore every "add the SDK / edit build.gradle" step the console shows next.**
   Expo prebuild wires all of that from our config — we only need the downloaded file.

### 2.2 Register the **iOS** app

1. Project Overview → **Add app** → **iOS**.
2. **Apple bundle ID** — must EXACTLY match `native.json` → `ios.bundleIdentifier`:
   **`com.edwisely-ai.student`**.
3. App nickname / App Store ID — optional.
4. **Download `GoogleService-Info.plist`.**
5. ⛔ **Ignore the CocoaPods / AppDelegate steps** — prebuild handles them.

### 2.3 Enable the services

- **Firestore** — Build → **Firestore Database** → **Create database** → pick a region
  (can't be changed later) → start in **production mode** and then write proper
  **security rules** (production mode denies all by default; test mode is open for 30
  days — fine for early dev, NOT for release). Rules live in the console → Firestore →
  Rules.
- **Cloud Messaging (FCM)** — enabled by default for Android once the app is registered.
  **iOS needs an APNs key:** Project Settings → **Cloud Messaging** → _Apple app
  configuration_ → upload an **APNs Authentication Key (.p8)** from your Apple Developer
  account. Without it, iOS devices get a token but **push delivery to iOS silently
  fails.** (Requires a paid Apple Developer account + Push Notifications capability on
  the App ID — the `aps-environment` entitlement is already set in `app.config.ts`.)
- **Crashlytics** — Release & monitor → **Crashlytics** → follow the enable prompt. It
  starts showing data after a build that includes the SDK sends its first
  crash/report.

---

## 3. What to do on OUR side (after the console)

Almost everything is already wired in the repo. Per brand, you only drop in the two
downloaded files and rebuild.

### 3.1 Copy the downloaded config files

Put them in the **brand folder** (paths are already declared in
`brands/edwisely/native.json` → `firebase`):

```
brands/edwisely/google-services.json        ← from §2.1 (Android)
brands/edwisely/GoogleService-Info.plist    ← from §2.2 (iOS)
```

> These files are brand-specific secrets-ish config. Keep each brand's pair under its
> own `brands/<brand>/` folder. They are consumed at **prebuild** time, not runtime.

### 3.1a Add the Android notification icon (required for Android 8.0+)

Android 8.0+ needs a dedicated small-notification icon — **a WHITE silhouette on a
TRANSPARENT background.** Without it, a backgrounded push shows a plain white square in
the status bar. (iOS needs nothing — it uses the app icon.)

Place a PNG here — path already declared in `native.json` → `assets.notificationIcon`:

```
brands/edwisely/assets/notification-icon.png    ← white silhouette, transparent bg
```

- **Format:** monochrome (white + transparent only — Android ignores color and re-tints
  it), square, ideally **96×96 px or larger** so it scales down crisply. Only the alpha
  channel matters; any opaque pixel is drawn white.
- **Tint:** the status-bar tint is set from `native.json` → `assets.notificationColor`
  (currently the plum `#7E4A8E`). Change it there if needed.
- **Wiring:** the `plugins/withNotificationIcon` config plugin copies this into the
  Android `drawable` resources and registers it as the Firebase Messaging default icon +
  color on every prebuild — nothing to do by hand. It's brand + Firebase gated; a brand
  without `assets.notificationIcon` (or without Firebase) simply skips it and Android
  falls back to the app icon.
- If the file is **missing** at prebuild, the plugin prints a warning and skips (prebuild
  still succeeds) — so add the PNG before you rely on push icons looking right.

### 3.2 Rebuild (this is a NATIVE change)

```bash
npm run brand:switch edwisely      # copies brand config → current-brand/
npx expo prebuild --clean          # regenerates android/ + ios/ with Firebase wired
npx expo run:android               # or: npx expo run:ios  (macOS: Xcode + CocoaPods)
```

Prebuild copies `google-services.json` into the Android project and
`GoogleService-Info.plist` into the iOS project automatically (via `googleServicesFile`
in `app.config.ts`) and applies the Firebase config plugins — **nothing to edit by hand
per platform.**

### 3.3 Verify the FCM token

On launch, the **Splash screen** requests notification permission, fetches the FCM
registration token, and:

- logs it to Metro: `[FCM] token: …`
- shows it on the splash (selectable, so you can copy it on-device).

If it prints `(unavailable — Firebase not in this binary yet)`, the running binary was
built **before** Firebase was added — do the `prebuild --clean` + run in §3.2. (A later
backend API will POST this token; the acquisition point already lives in
`src/app/SplashScreen.tsx`.)

Nothing else is required on our side — all the `app.config.ts` wiring
(`googleServicesFile` for both platforms, `POST_NOTIFICATIONS` on Android,
`aps-environment` + `UIBackgroundModes` on iOS, `useFrameworks: static`, and the
Firebase config plugins) is already in place and brand-gated.

---

## 4. Adding Firebase to a NEW brand

1. Create the Firebase project + apps in the console (§2) using **that brand's**
   `android.package` / `ios.bundleIdentifier` from its `native.json`.
2. Add a `firebase` block to `brands/<brand>/native.json`:
   ```json
   "firebase": {
     "googleServicesJson": "./google-services.json",
     "googleServicesPlist": "./GoogleService-Info.plist"
   }
   ```
3. Drop the two downloaded files into `brands/<brand>/`.
4. Add a white-silhouette `notification-icon.png` under `brands/<brand>/assets/` and the
   `assets.notificationIcon` / `assets.notificationColor` fields to its `native.json`
   (see §3.1a). Optional but recommended for correct Android push icons.
5. `npm run brand:switch <brand>` → `npx expo prebuild --clean` → run.

**A brand with NO Firebase:** just omit the `firebase` block from its `native.json`.
The plugins + `googleServicesFile` are skipped, prebuild still succeeds, and every
`firebase.*` call is a silent no-op.

---

## 5. Using Firebase in a module

Import the seam. Never the SDK.

```ts
import { firebase } from '@core/firebase';
```

### 5.1 Messaging (FCM)

```ts
// Ask for notification permission. iOS shows the alert/badge/sound prompt; Android 13+
// shows the POST_NOTIFICATIONS runtime dialog (handled inside the seam — without it,
// Android silently drops every notification even though the token is valid).
const granted = await firebase.messaging.requestPermission();

// The registration token (send this to the backend to target the device).
const token = await firebase.messaging.getToken(); // string | null

// Foreground messages. Returns an unsubscribe — call it on cleanup.
useEffect(() => {
  const unsub = firebase.messaging.onMessage((payload) => {
    // payload is a plain Record<string, unknown>
  });
  return unsub;
}, []);
```

**Foreground display is automatic.** `<NotificationBanner/>` (mounted once in `AppProviders`)
already subscribes to `onMessage` and shows an in-app top banner for any foreground message —
you don't need to handle `onMessage` yourself just to display it. The OS shows the tray
notification only when the app is **backgrounded**; the banner covers the foreground gap. To
raise your own in-app banner from anywhere: `showNotification({ title, body })` from
`@core/utils`.

### 5.2 Crashlytics — fatal crashes + ANRs only (nothing to call)

**We report only fatal crashes and ANRs (Android "not responding").** Both are captured
**automatically** by the SDK once it's built in — no code, no per-screen calls.

- **Non-fatal / custom reporting is intentionally OFF.** `logger.error(err, ctx)` logs to
  the dev console but does **not** forward to Crashlytics. Caught/handled errors and
  render errors recovered by the root `ErrorBoundary` are therefore **not** reported —
  by design.
- **User tagging IS wired.** `RootNavigator` calls `firebase.crashlytics.setUserId()` on
  every session change (login / cold-start restore / logout), so each fatal/ANR report is
  tied to the signed-in student (cleared to anonymous on logout). You don't call this
  yourself.

The `recordError` / `log` wrappers still exist in the seam if we ever decide to turn
non-fatal reporting back on — flip the one line in `logger.error` (and/or call
`firebase.crashlytics.recordError(err, ctx)`) — but **don't add such calls now** unless
that decision changes.

### 5.3 Firestore — read / write / **listen**

Paths are Firestore reference paths. **Even** number of segments = a document
(`collection/doc`); **odd** = a collection (`collection`).

```ts
// ── One-shot read ────────────────────────────────────────────────
const profile = await firebase.firestore.getDoc<Profile>(`profiles/${uid}`);

// ── Write (merge — updates fields, doesn't clobber the whole doc) ─
await firebase.firestore.setDoc(`profiles/${uid}`, { lastSeen: Date.now() });

// ── Delete ───────────────────────────────────────────────────────
await firebase.firestore.deleteDoc(`profiles/${uid}`);

// ── One-shot query ───────────────────────────────────────────────
const items = await firebase.firestore.queryCollection<FeedItem>('activityFeed', [
  { field: 'courseId', op: '==', value: courseId },
]);
```

**Real-time listeners** — fire immediately with the current value, then again on every
server change, and return an **unsubscribe** function:

```ts
// Live single document
useEffect(() => {
  const unsub = firebase.firestore.onDoc<Profile>(`profiles/${uid}`, (profile) => {
    setProfile(profile); // null when the doc doesn't exist / is deleted
  });
  return unsub; // cleanup stops the listener
}, [uid]);

// Live collection query
useEffect(() => {
  const unsub = firebase.firestore.onCollection<FeedItem>('activityFeed', setItems, [
    { field: 'courseId', op: '==', value: courseId },
  ]);
  return unsub;
}, [courseId]);
```

> **Always return the unsubscribe from your effect's cleanup.** A Firestore listener
> that isn't torn down keeps an open server stream and re-renders after the screen is
> gone. `onDoc`/`onCollection` already swallow listener errors (permission/network) so a
> transient failure never crashes the app — your callback just keeps its last value.

Supported query `op`s: `== != < <= > >= in array-contains` (see
`FirestoreQueryConstraint` in `types.ts`).

---

## 6. Extending the seam (when a method is missing)

If a module needs a Firebase capability the wrapper doesn't expose yet (e.g. a
transaction, `arrayUnion`, an `onSnapshot` with metadata), **add it to the seam** — do
NOT import the SDK in the module.

1. Add the method to the interface in `src/core/firebase/types.ts`
   (`FirestoreWrapper` / `MessagingWrapper` / …).
2. Implement it in the real wrapper (`firestore.rnfb.ts` / `messaging.rnfb.ts` / …),
   keeping the **lazy-require guard** (return the safe no-op when the native module is
   absent).
3. Add the matching no-op to the stub (`firestore.ts` / …) so brands/binaries without
   Firebase still satisfy the type.
4. `npm run typecheck && npm run lint`.

That's it — every caller now has the new method through the same single path. This is
what keeps Firebase access **defined once**: one interface, one real impl, one stub,
zero duplication across modules.

### Going live on a stubbed service (auth / analytics / remoteConfig)

Same shape as messaging/crashlytics/firestore were done:

1. `npx expo install @react-native-firebase/<service>`
2. Add its config plugin (if it has one) to `firebasePlugins` in `app.config.ts`.
3. Create `<service>.rnfb.ts` implementing the interface with a lazy-require guard.
4. Swap `<service>Stub` → `<service>Rnfb` in `src/core/firebase/index.ts`.
5. Rebuild (native change).

---

## 7. Troubleshooting

| Symptom                                                                        | Cause / fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FCM token prints `(unavailable …)`                                             | Binary built before Firebase was added → `npx expo prebuild --clean` + run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Android: token OK but no notification arrives**                              | (1) **Android 13+ needs the `POST_NOTIFICATIONS` runtime grant** — `firebase.messaging.requestPermission()` prompts for it (handled in the seam); if the user denied it, notifications are silently dropped. Check `adb shell dumpsys package <pkg> \| grep POST_NOTIFICATIONS`. (2) A console **"notification" message only auto-displays when the app is BACKGROUNDED** — in the foreground it fires `onMessage` with no UI. Press Home, then send. (3) Aggressive OEMs (Xiaomi/MIUI, Oppo, Vivo) may need Autostart / battery "no restrictions" enabled for the app. |
| `google-services.json` not found at prebuild                                   | File missing under `brands/<brand>/`, or `native.json` `firebase` block absent, or forgot `npm run brand:switch <brand>`.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Android build: "No matching client found for package name"                     | Console **Android package name** ≠ `native.json` `android.package`. Re-register with the exact package.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| iOS build config mismatch                                                      | Console **bundle ID** ≠ `native.json` `ios.bundleIdentifier`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| iOS gets a token but no notifications arrive                                   | APNs **.p8 key** not uploaded to Firebase (Project Settings → Cloud Messaging), or no paid Apple Developer account / Push capability.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Firestore reads return empty / permission-denied                               | Firestore **security rules** deny it (production mode default). Fix the rules in the console.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ESLint error: "Call @core/firebase wrappers, never the Firebase SDK directly." | You imported `@react-native-firebase/*` in a module. Use the seam; if a method is missing, extend it (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

---

## 8. NOT yet wired — do these when push goes live

Everything above is done. These runtime pieces are **intentionally deferred** until the
backend actually sends notifications — nothing depends on them for the token/Firestore/
Crashlytics work that's live today. Tracked in `TODO.md` → _Firebase / Push_.

- **Send the token to the backend.** The FCM token is fetched on the Splash screen but
  only logged/shown — no API sends it yet. Add the POST at that acquisition point
  (`src/app/SplashScreen.tsx`) once the endpoint exists.
- **Token refresh.** FCM tokens rotate; we fetch once at launch. Add `onTokenRefresh` to
  `MessagingWrapper` (seam) and re-POST the new token, or stale tokens will silently stop
  receiving.
- **Background / quit-state handler.** `onMessage` only fires in the **foreground**. To
  react to **data** messages while backgrounded/killed, register
  `messaging().setBackgroundMessageHandler(...)` in the app entry (`index.ts`) — behind a
  new seam method, never the SDK directly.
- **Notification channel (optional).** Android uses FCM's default channel. If product
  wants a named channel (custom importance/sound), add one and set
  `default_notification_channel_id` (extend `withNotificationIcon` or a sibling plugin).

---

## Related docs

- `LOCAL_BUILD.md` — full new-machine setup → run → signed release.
- `CONVENTIONS.md` — the rules every module follows (incl. the Firebase seam rule).
- `README.md` — architecture overview, add-brand.
