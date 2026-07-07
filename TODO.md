# TODO / Backlog — deferred improvements

A running list of "later" items. **How to use:** add items as we find them, work them
**one by one when there's time**, and **remove** each when done (or move to a Done log).
Prefer **minimal changes**; these are suggestions/cleanups, not blockers. Each item
notes priority and the files involved so it can be picked up cold.

Legend: 🔴 high · 🟡 medium · 🟢 low/nice-to-have · ⛔ blocked-on-someone

---

## Coding assessment

- [ ] 🔴 ⛔ **exam-guard has no Android native code.** `react-native-exam-guard`
      (`file:` dep in the coding-assessment module) ships only JS `src/` + an iOS podspec —
      **no `android/` folder**. `withExamGuard` wires it as a Gradle project pointing at that
      missing folder, which fails the whole Android build (`Could not resolve project
:react-native-exam-guard`). **`./plugins/withExamGuard` is currently commented out in
      `app.config.ts`** to unblock Android builds. Module owner must add exam-guard's Android
      implementation, then re-enable the plugin + `prebuild --clean`. (Blocked-on-owner.)

## Firebase / Push

Full context + rationale in **`FIREBASE.md` §8** ("Not yet wired"). The seam, native
setup, Crashlytics (fatal + ANR), Firestore, and the Android notification icon are done;
these are the runtime pieces deferred until backend push is live.

- [ ] 🔴 **Send FCM token to backend.** Token is fetched/logged on Splash but no API
      posts it yet. Add the POST at the acquisition point once the endpoint exists.
      ([SplashScreen.tsx](src/app/SplashScreen.tsx))
- [ ] 🟡 **Token refresh.** Add `onTokenRefresh` to `MessagingWrapper` and re-POST the
      rotated token. ([messaging.rnfb.ts](src/core/firebase/messaging.rnfb.ts), [types.ts](src/core/firebase/types.ts))
- [ ] 🟡 **Background/quit message handler.** Register `setBackgroundMessageHandler` in
      `index.ts` behind a new seam method (for data messages while backgrounded/killed).
- [ ] 🟢 **Named notification channel** (custom importance/sound) via
      `default_notification_channel_id`, if product wants it.

_Done: Android 13+ POST_NOTIFICATIONS runtime prompt (in the messaging seam); foreground
in-app banner (`<NotificationBanner/>` + `showNotification`)._

## Assessments

- [ ] 🟡 **Re-enable objective tab-switch logging.** The `/test/logTabSwitch` call is
      TEMPORARILY DISABLED (commented out) in the objective exam flow per request — no tab-switch
      proctoring (log + threshold force-submit) right now. Re-enable by uncommenting the block in
      `tabRef.current`. ([ObjectiveExamScreen.tsx](src/modules/assessments/screens/ObjectiveExamScreen.tsx))

## Auth / API

- [ ] 🟡 **Confirm `getProfile` response shape.** `authApi.getProfile()` now calls
      the real `POST /user/v2/getProfile`, but the success `data` field names couldn't
      be verified (login endpoints not deployed → no token to test). It maps
      defensively (`name` OR `first_name`+`last_name`, `roll_number`, `user_id`) —
      verify against a real success response and tighten. ([authApi.ts](src/modules/auth/services/authApi.ts))
- [ ] 🟡 **Protected-endpoint 401 contract.** Refresh-on-401 is wired in the API
      client, but how a _protected_ endpoint signals an expired access token (in-body
      status vs message) isn't documented yet — confirm and tighten the detection.
