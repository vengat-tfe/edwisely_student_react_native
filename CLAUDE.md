# Project rules for Claude

## ⛔ APPROVAL REQUIRED — do not add anything without explicit approval

Before creating, scaffolding, generating, installing, or modifying ANYTHING in
this project, STOP and ask for explicit approval first. Propose what you intend to
do (files, commands, packages) and wait for a clear "yes" before acting.

This applies to — but is not limited to:

- creating or editing source files, components, modules, screens
- running the plop generator (`npm run module ...`)
- adding a brand, mock server, demo, or example code
- installing/updating npm dependencies
- changing config (eslint, tsconfig, babel, app.config.ts, eas.json, etc.)
- generating native projects (`expo prebuild`)

ALLOWED without asking: read-only inspection and non-mutating verification —
`Read`/`Grep`/`Glob`, `npm run typecheck`, `npm run lint`, `npm test`,
`git status`/`git diff`, `expo config`, `expo-doctor`.

If a request is ambiguous about scope, ask before making changes. Default to
proposing a plan and waiting, not acting.

---

## Project context

White-label Expo + TypeScript (strict) React Native foundation. See:

- `ADDING_A_FEATURE.md` — the exact step-by-step playbook for building a feature
  from a prototype + API doc (developers follow this whenever creating a feature)
- `README.md` — overview, add-module, add-brand
- `LOCAL_BUILD.md` — local Android build & release runbook
- `CONVENTIONS.md` — the rules every feature module follows
- `MODULE_PROMPT.md` — paste-in prompt for generating a module
- `FIREBASE.md` — Firebase console setup + the `@core/firebase` seam usage
- `EXAM_GUARD.md` — the exam-lockdown library (`react-native-exam-guard`): what it does,
  how it's vendored + autolinked, and how to use `runPreFlightCheck` / `<ExamSessionGuard>`

Architecture in one line: `core/` (shared toolbox, owner-reviewed) + `modules/`
(one folder per feature, single-owner); server state via TanStack Query, client
state via Redux Toolkit; brands via `APP_BRAND` + `app.config.ts`; boundaries and
import rules enforced by ESLint.

---

## 📱 Cross-platform (iOS + Android) is MANDATORY

This app ships on **both Android and iOS**. Every component, widget, hook, util,
API call, and native integration MUST work on **both** platforms. Treat "works on
my platform" as **not done**.

- **Default to cross-platform APIs.** Prefer pure-JS / RN core APIs that behave the
  same on both. Avoid platform-only APIs unless you provide an equivalent on the
  other platform. Known one-sided traps: `ToastAndroid`, `BackHandler`,
  `PermissionsAndroid`, `Settings` (iOS-only), `ActionSheetIOS`, elevation vs
  shadow\*, `StatusBar` translucency. When you need platform-specific behaviour,
  branch with `Platform.OS` / `Platform.select` and implement **both** sides.
- **If something is unavoidably platform-specific, HIGHLIGHT it loudly.** Whenever a
  component/widget/feature works on one platform but not the other (or behaves
  differently), you MUST call it out explicitly — in your reply to the dev AND in a
  code comment at the site. Use this exact shape so it's greppable:

  ```ts
  // ⚠️ PLATFORM: Android-only — ToastAndroid has no iOS equivalent. iOS falls back to <X>.
  ```

  Never silently ship a one-platform behaviour. Surfacing it up front is what keeps
  multiple devs from re-discovering the gap later.

- **Use the shared global overlays — never roll your own (or native) per module.**
  These are the ONE cross-platform implementation; every module (current and future)
  reuses them. Building a new module that needs a toast/alert/confirm? Import these,
  don't reinvent.
  - **Toasts (general, non-blocking)** → `showToast(message)` from `@core/utils`
    (backed by `<ToastHost/>`, a pure-JS Animated overlay). Do **not** use
    `ToastAndroid` (Android-only) or a module-local toast.
  - **Alert (OK popup)** → `showAlert(message, onOk?, title?)` from `@core/utils`.
  - **Confirmation (two buttons)** → `showConfirm({ message, title?, confirmText?,
cancelText?, destructive?, onConfirm?, onCancel? })` from `@core/utils`.
    Alert/confirm are rendered by `<DialogHost/>` — a themed, app-font popup. Do
    **not** call native `Alert.alert` in screens; route through these so every popup
    looks the same on iOS + Android.
  - **Blocking loader for ACTION API calls** (save / submit / complete / delete /
    log / any mutating request the user must wait on) → `showLoader(label)` +
    `hideLoader()`, or the wrapper `withLoader(label, () => api…)`, from `@core/utils`
    (backed by the global `<LoaderHost/>`). This is the ONE global blocking loader —
    use it for EVERY mutating action so feedback is identical app-wide. It's an
    absolute-fill overlay (NOT `<LoadingOverlay/>`, which is a root RN `Modal` that
    renders inconsistently on the New Arch — avoid it for new code), reference-counted,
    and held on screen a minimum time so a fast API still shows it. Pattern:
    `showLoader('Saving…')` → on success `showToast(api.message)` → on failure
    `showAlert(api.message)` → always `hideLoader()` in `finally`. (`<Loader>` /
    `Skeleton` are still for read/list fetches — see "Loading states".)
    ⚠️ Same JS-overlay caveat as toast/alert: a host renders BELOW a native `Modal`, so
    the root loader won't show over a **native-Modal** bottom sheet. Two fixes: (1)
    build sheets as absolute-fill overlays (the rule above) — then the root loader
    already covers them; or (2) render an extra `<LoaderHost/>` INSIDE the native-Modal
    sheet — the seam broadcasts to every mounted host, so `showLoader` then shows above
    the sheet too.
  - Implementation gotchas already solved in the shared host (don't reintroduce them
    in a copy): it's a **plain absolute-fill overlay, NOT a root RN `Modal`** (a root
    `Modal` renders inconsistently above `react-native-screens`), uses **no
    `elevation`** (dims unevenly over SVG/gradient headers), and **dismisses the
    keyboard on show**. Caveat (same on both platforms): JS overlays render below
    native `Modal`s — fire a toast/alert _after_ a native modal closes.
- **Offline handling is AUTOMATIC for API calls — don't re-implement per screen.** The
  `@core/api` `request()` chokepoint blocks every call while offline: an **action** call
  (POST/PUT/PATCH/DELETE — save/submit/send/delete/log) shows the shared **"No internet
  connection…"** alert and aborts; a **read** (GET) aborts silently (the global "You are
  offline" banner + each screen's retry/error state already cover loads — so no popup spam
  on every screen). The thrown `offlineError` flows through normal error handling, so
  loaders clean up. For any **non-API** internet action (open a WebView, a download, a
  gated refresh), call `if (!ensureOnline()) return;` from `@core/utils` BEFORE it (also
  call it before `showLoader` if you want to avoid a brief loader flash on an offline
  action). Never roll your own NetInfo check / offline popup — use `ensureOnline()` /
  `isOnline()` / `showOfflineAlert()`. If a screen catches its OWN errors into an inline
  banner / "something went wrong", skip the offline one so it isn't double-messaged:
  `catch (e) { if (isOfflineError(e)) return; …inline error… }` (`isOfflineError` from
  `@core/api`). The global popup handler already skips offline automatically.
- **"Press back again to exit"** on a root/home screen → `useDoubleBackExit()` from
  `@core/hooks` (Android-only by design; no-op on iOS). Attach it on the home screen
  only; it's scoped via `useFocusEffect` so deeper screens keep normal back nav.
- When in doubt, state the platform support explicitly ("verified on Android only —
  needs an iOS check") rather than implying it works everywhere.

---

## Building UI from a prototype — match it 1:1

When given a complete HTML/design prototype for a module, **replicate it exactly.**
This is the governing rule for prototype-driven modules and it overrides the
"map colors to theme tokens" guidance in `CONVENTIONS.md` (that's for building
_without_ a pixel-exact prototype). See `CONVENTIONS.md` → "Prototype-driven modules".

### ⛔ THE METHOD — transcribe the prototype's CSS; do NOT eyeball screenshots

The prototype HTML/CSS is the **literal spec.** Pixel-exactness lives in the
hundreds of exact values on a screen (≈30 elements × ~10 properties each), and you
**cannot** get them by looking at a rendered screenshot and approximating —
eyeballing catches gross/structural diffs but silently misses the long tail of
exact numbers, which is what produces "still 25+ small issues after many passes."
**Screenshots/renders are for FINAL confirmation only — never for deriving values.**

**Tooling:** `npm run proto:extract -- <prototype.html> [selector]` parses the
prototype and prints each element's exact properties (variables resolved,
`color-mix()` computed, `line-height` → px, `font-weight` → font file, shorthand
expanded) **plus a paste-ready RN `StyleSheet` stub** — transcribe from that, not
from a screenshot. The repeatable procedure is the `prototype-port` skill
(`.claude/skills/prototype-port/`).

Build every screen **element by element**:

1. Find that element's exact CSS rule(s) in the prototype (`.class { … }` + every
   `:root` token it references) — or just run the extractor for that selector.
2. Reproduce **every** property in the RN `StyleSheet`, transcribing the exact
   number — don't round, don't guess, don't skip a property, don't invent one.
3. Only after the whole screen is transcribed do you screenshot to confirm.

**HTML/CSS → React Native conversion (these traps cause the "many small issues"):**

| CSS                                  | React Native                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `line-height: 1.55` (unitless)       | absolute px → `lineHeight: Math.round(fontSize * 1.55)`                                                                               |
| `font-weight: 500 / 600 / 700`       | the matching font FILE, not `fontWeight` → `Inter_500Medium` / `_600SemiBold` / `_700Bold` (serif & mono have their own weight files) |
| `font-style: italic`                 | the italic font file (e.g. `InstrumentSerif_400Regular_Italic`), not `fontStyle`                                                      |
| `padding: 18px 14px 4px`             | explicit `paddingTop/Right/Bottom/Left` — RN has no 3/4-value shorthand                                                               |
| `letter-spacing: 0.2px`              | `letterSpacing: 0.2`                                                                                                                  |
| text in a `<div>`                    | RN `<Text>` has **no** default margin and its line-height differs — set both explicitly                                               |
| flex `gap`                           | RN supports `gap`, but RN `flexDirection` defaults to **column** (CSS = row) — set it                                                 |
| `border: 1px dashed var(--lineSoft)` | `borderWidth:1, borderStyle:'dashed', borderColor: lineSoft`                                                                          |
| `background: color-mix(… N% …)`      | precompute the hex/rgba in `theme.ts` (RN has no `color-mix`)                                                                         |
| `box-shadow`                         | `elevation` (Android) — but this design uses borders, not shadows                                                                     |
| `:focus-within { border-color }`     | track focus in state, or accept the static border                                                                                     |

**Before building any prototype screen:** confirm the module `theme.ts`
colors/fonts/radii match the prototype `:root` **1:1** — they're the foundation; if
one token drifts, every element drifts.

**Definition of done:** every element's every property traces back to a prototype
CSS value. "Looks close" is NOT done.

### Supplementary prototype rules

- **Colors & fonts** — take the prototype's exact values (from its CSS `:root`) into
  a module-local `theme.ts` (e.g. `src/modules/notify/theme.ts`). Don't approximate
  with app tokens. Trade-off accepted: a pixel-exact module won't auto-adapt to dark
  mode / other brands.
- **Icons** — `react-native-svg` with the prototype's exact `<svg>` paths. NEVER use
  emoji as icon stand-ins (they render as OS colored glyphs and never match).
- **Fonts** — embed `.ttf` natively via the `expo-font` config plugin (`app.config.ts`
  - `assets/fonts/` + `@core/theme/FONT_MAP`). App-wide families: Inter / Instrument
    Serif / JetBrains Mono. Embedding is a native change → needs a rebuild.
- **Press feedback on every tappable** via `@core/components` `Touchable` (scale +
  optional bg). No bare `Pressable` with a static style.
- **Selection affordances** — always-visible checkbox/radio (not a mark only when
  selected); selected state must persist when a sheet/picker reopens.
- **Native inputs** — native date/time (`@react-native-community/datetimepicker`) and
  file pickers (`expo-document-picker`), not text inputs or mocks.
- **No API yet** — fake data lives only in `services/` (or a `data/` file); build the
  full flow now and swap the service later.

## Components — reuse core first, don't duplicate

Before building ANY component, run **`npm run components:list [term]`** to search
`@core/components` and every module's `components/`, and reuse what fits. If it's not
in core, build it LOCAL in your module by default; promote to `@core/components` ONLY
when a 2nd module actually needs it OR it's a true module-agnostic primitive
(Button/Input/Modal/Avatar/Badge/Spinner) — and a core component must carry no module
logic (`@core` can't import `@modules`). Promotion is additive + owner-reviewed. Full
rule: `CONVENTIONS.md` → "Components — reuse core first; promote only true generics".

## Firebase — go through the `@core/firebase` seam, NEVER the SDK

All Firebase (FCM messaging, Crashlytics, Firestore read/write/**listen**) is defined
ONCE in `src/core/firebase` behind typed wrappers. Modules call
`firebase.<service>.<method>()` from `@core/firebase` — they NEVER import a
`@react-native-firebase/*` SDK (ESLint bans it inside `src/modules`). This applies to
**any Firestore/Firebase task, in any module, by any developer** — there must be exactly
one implementation of each Firebase concern; **no duplication, no second call path.**

- **Firestore** — `firebase.firestore.getDoc / setDoc / deleteDoc / queryCollection`
  (one-shot) and `onDoc / onCollection` (real-time listeners returning an unsubscribe —
  always return it from the effect cleanup).
- **Crashlytics** — tracks **fatal crashes + ANRs only** (both automatic — nothing to
  call). Non-fatal reporting is intentionally OFF (`logger.error` does NOT forward to
  Crashlytics); don't add `recordError`/`log` calls unless that decision changes.
  `setUserId` is already wired in `RootNavigator` on every session change.
- **Messaging** — `firebase.messaging.requestPermission / getToken / onMessage`.
- **Missing a method?** EXTEND the seam (interface in `types.ts` → real impl in
  `*.rnfb.ts` with the lazy-require guard → no-op in the stub) — do NOT reach around it.
- **Native/console setup, per-brand config files, and full usage examples:** `FIREBASE.md`.
  Adding/removing a Firebase native dep or brand config is a native change → rebuild
  (`prebuild --clean` + run).

## Realtime — one seam, `@core/realtime`, NEVER the `centrifuge` SDK

All Centrifugo/WebSocket realtime is defined ONCE in `src/core/realtime` behind a typed
seam. Screens call **`useRealtimeSubscription(intent, handlers)`** from `@core/realtime`
(subscribe while focused, auto-unsubscribe on blur/unmount); they NEVER import `centrifuge`
(ESLint bans it inside `src/modules`). The single client's connect/disconnect is wired ONCE
in `RootNavigator` (`useRealtimeLifecycle`) off "authenticated + foreground" — don't re-wire it.

- **Channels are built by the BACKEND from intent** (`{ featureId, scope, activityId? }`) — you
  never format channel strings.
- **Apply-then-reconcile:** in `onEvent`, apply the payload directly (nudge); only on a
  `version`/`epoch` gap does the seam call `onGap` → do a **silent** `invalidateQueries` (REST is
  truth; cache-first keeps the UI stable). The seam already dedupes on `event_id`.
- **`casestudy` is now on this seam too** (migrated 2026-08). Its old private `socket.io` client
  talked to `app_socket.py` at `/app-socket/socket.io`; that stack was DELETED backend-side and
  404s on production, so case-study realtime had silently been dead. It now uses
  `useRealtimeSubscription({ featureId: 34, scope: 'group', activityId: groupId })`. **Both**
  `centrifuge` and `socket.io-client` are ESLint-banned inside `src/modules`. Its presence is
  wired through the seam's `onPresence` handler (`REALTIME.md` → "Presence"), but the "in the room"
  dots are TEMPORARILY forced green (CS-36) until live presence is confirmed on-device.
  **Case study does NOT poll** (2026-10-07 — the polls spiked prod DB CPU to 90%): faculty close =
  `assessment_closed`, report ready = `live` `*_report_generated`, schedule edits = `schedule_updated`
  on the personal `notify:` channel. Don't re-add a `setInterval` refetch — `REALTIME.md` → "Case study".
- Missing a client method? EXTEND the seam (`types.ts` interface → `client.ts`), don't reach around it.
- Pure-JS dep (no native) → JS-only change, no rebuild. Full contract + usage: **`REALTIME.md`**.

## Exam Guard — go through the `react-native-exam-guard` library, READ `EXAM_GUARD.md` first

Exam lockdown / proctoring (screenshot block, kiosk, pre-flight device checks, violation
monitoring) is ONE vendored native library at `library/react-native-exam-guard`, consumed via
its **public API** (`import { … } from 'react-native-exam-guard'`). **Before doing ANY
exam-guard work — using it in a screen, changing the library, debugging the native module,
touching the pre-flight/kiosk/Device-Admin flow — you MUST read `EXAM_GUARD.md`.** It is the
single source of truth for what it does per-platform, how it's wired, and how to use/compile it.

Non-negotiables (full detail + code in `EXAM_GUARD.md`):

- **Use the public API only** — `runPreFlightCheck()` to gate entry, `<ExamSessionGuard examId
candidateId config>` around the exam UI, `useExamSession()` for violations, `requestExamAdmin()`
  to grant the lockdown permission. **NEVER reach into `NativeModules.ExamGuardNative` from a
  screen** — if a native method isn't exposed, add it to the library's public API + rebuild `dist`.
- **Autolinking only** — the library autolinks (Android `ExamGuardPackage` + its own
  `AndroidManifest.xml` merge; iOS podspec). ⛔ **Never enable `plugins/withExamGuard.js`** (manual
  linker → double-registration build failure).
- **Cross-platform is asymmetric** — Android kiosk/grant is programmatic (Device Admin); iOS
  lockdown is **Guided Access**, user-enabled (instruction + check only). Handle both.
- **`dist/` is what ships**, not `src/`. Editing the library `src/` → rebuild `dist/index.js`
  (esbuild) AND hand-update `dist/index.d.ts`. Native/manifest/gradle changes → `prebuild --clean`
  - rebuild. Keep the vendored copy in sync with its reference/canonical copies.

## Loading states — `<Loader>` by default, `Skeleton` for known layouts

Use the shared `@core/components` loaders — never a bare `ActivityIndicator` or a
per-module spinner. **Default = `<Loader>`** (inline spinner + serif label, below the
header) for list/initial/detail fetches; **the global blocking loader**
(`showLoader`/`hideLoader`/`withLoader` from `@core/utils`, backed by `<LoaderHost/>`)
for blocking ACTION API calls (save/submit/complete/delete/log) — see the "shared
global overlays" rule above; button `loading` prop for buttons; footer spinner for pagination;
`RefreshControl` for pull-to-refresh. Reach for **`Skeleton`** ONLY for the **first
paint** of a screen with a **known, content-shaped layout** (profile/cards/lists) —
compose core `<Skeleton>` blocks into a screen-shaped `…Skeleton` that mirrors the real
layout (no layout jump); a screen uses skeleton **or** `<Loader>`, not both; refetch /
pagination / unknown shape / modals always use `<Loader>`. Full rule: `CONVENTIONS.md`
→ "Loading states" → "Skeleton vs `<Loader>`".

**Tab / segment switch must feel instant — flip the highlight first, loader the content.**
Never let the heavy incoming panel block the tap. The active-tab highlight updates
**immediately**; the incoming **content** shows a placeholder until it's ready. Pick the
placeholder to keep "skeleton **or** `<Loader>`, not both" for that screen: if the screen
already has a content-shaped `…Skeleton` (used for its first paint), **reuse that same
skeleton** for the switch (e.g. `PlannerScreen` renders `<PlannerSkeleton />` /
`<PlannerSkeleton goals />`); otherwise show a centered `<Loader>` (in a `tabLoading`
container: `{ alignItems:'center', justifyContent:'center', paddingVertical:60 }`). Two
cases by where the delay is:

- **Lazy-data tab** (the tab's query fires on activate) → gate the `<Loader>` on that
  query's `isPending` (e.g. `CourseDetailScreen`'s materials/practice tabs).
- **Eager-data tab** (data already cached, so the cost is the **render**, not a fetch) →
  drive the highlight off the urgent `tab` state but the content off
  `const deferredTab = useDeferredValue(tab)`, and show the `<Loader>` while
  `tab !== deferredTab` (e.g. `PlannerScreen`'s Tasks/Weekly-goals). Gate the content on
  `!switching && deferredTab === …` so the loader replaces (not overlaps) the old panel.
  Don't fake it with a fixed `setTimeout` — a constant delay is either still janky or
  needlessly long.

## Rich question content (HTML / images / LaTeX) — the three perf rules

Question, option and solution bodies are faculty-authored HTML. They are the heaviest thing the
app renders, and every "the test lags / the result card takes a second to open" bug so far has
been one of these three mistakes. When you touch **any** renderer (`@core/components` `RichHtml`,
a module `RichContent`/`MathText`, or a screen that shows a question), keep all three:

1. **Only LaTeX may reach a WebView.** Plain HTML — bold, lists, tables, `<img>` — renders on the
   NATIVE `RichHtml` (`react-native-render-html`) path. A WebView costs a process, a page load and
   an async height round-trip; on a question list that's the whole lag. Gate on a `hasMath()`-style
   test, never on "does it have tags".
2. **A WebView's `source` MUST be a stable object.** `source={{ html }}` is a NEW object every
   render, so an unrelated parent re-render (an option tap, a 1-second timer tick) makes
   react-native-webview reload the page — refetching remote images and any CDN asset. Always
   `const source = useMemo(() => ({ html }), [html])`. Same for `injectedJavaScript`/`style`.
3. **`memo` every question/option/card component.** Exam and result screens re-render constantly
   (selection state, countdown, refetch). Without `memo` each tick re-renders — and re-parses —
   every question body and remounts its images. `RichText`, `QuestionContent` and `ReviewCard` are
   memoized for exactly this reason; keep new ones that way.

Images inside HTML: their real height is only known once the bytes arrive, so a first paint has to
guess and then correct — a visible jump (a 720×1558 screenshot lands at ~2.2× the content width).
`RichHtml` keeps a module-level `imgRatioCache` keyed by URI so every LATER mount is jump-free.
Don't remove it, and give a standalone `question_img`/`solution_image` a FIXED height box (they
already have one) so a load never reflows the page.

⚠️ Known remaining offenders (same bug 2, not yet fixed): `src/modules/live-interactive-teaching/RichContent.tsx`
and `src/modules/challenges/MathText.tsx` still pass an inline `source={{ html }}`.

## Build & repo gotchas (apply on every machine)

- **Brand config is a gitignored copy.** `@brand` → `current-brand/`. After a fresh
  clone AND after editing anything in `brands/<id>/`, run `npm run brand:switch <brand>`
  (e.g. `edwisely`) — otherwise the app runs with stale/empty brand config (modules
  won't mount; you'll see `NAVIGATE 'x' not handled`).
- **Commit messages are freeform** (commitlint was removed — no `feat:`/`fix:` prefix
  required). A `pre-commit` hook still runs `lint-staged` (eslint + prettier on staged
  files). Hooks need `node` on PATH; GUI git clients (GitHub Desktop) don't inherit it,
  so this repo relies on a per-machine `~/.config/husky/init.sh` that adds Node to PATH.
  If a hook 127-fails in a GUI, add that file (or commit from the terminal).
- **Fresh-clone setup:** `npm install` → `npm run brand:switch edwisely` →
  `npx expo prebuild --clean` → `npx expo run:ios|android` (macOS needs Xcode +
  CocoaPods). See `LOCAL_BUILD.md`.
- Added a native module or changed `app.config.ts` plugins? → rebuild
  (`prebuild --clean` + run). JS/TS-only change? → just a Metro reload.
