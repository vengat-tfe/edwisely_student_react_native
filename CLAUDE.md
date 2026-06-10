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

- **Toasts** → use `showToast` from `@core/utils` (backed by `<ToastHost/>`, a pure-JS
  Animated overlay). It works identically on iOS + Android. Do **not** use
  `ToastAndroid` directly. (Caveat, same on both: JS overlays render below native
  `Modal`s — fire toasts after a modal closes.)
- When in doubt, state the platform support explicitly ("verified on Android only —
  needs an iOS check") rather than implying it works everywhere.

---

## Building UI from a prototype — match it 1:1

When given a complete HTML/design prototype for a module, **replicate it exactly.**
This is the governing rule for prototype-driven modules and it overrides the
"map colors to theme tokens" guidance in `CONVENTIONS.md` (that's for building
_without_ a pixel-exact prototype). See `CONVENTIONS.md` → "Prototype-driven modules".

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
