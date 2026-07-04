# CONVENTIONS — how to build a module

Read this once. Every module follows it identically. Canonical examples:
`src/modules/auth` (REST login) and `src/modules/sample` (CRUD).

## Layers (enforced by eslint-plugin-boundaries)

- `@core` — shared, owner-reviewed. Stable. You consume it; you don't edit it.
- `@modules/<name>` — your single-owner feature. Self-contained.
- `@store`, `@app` — store spine + navigation host (owner-reviewed).
- `@brand` — active flavor config (runtime tokens, flags, apiBaseUrl).

## The 8 rules (CI fails if you break them)

1. **Module folder layout is fixed** (use `npm run module <name>`):
   `screens/ components/ hooks/ services/ store/slice.ts routes.tsx types.ts index.ts`
2. **Cross-module imports go through the barrel only**: `@modules/other` — never
   `@modules/other/screens/...`. Other modules may import only what your
   `index.ts` exports.
3. **Networking/storage via core only.** Use `@core/api` (`api`/`request`) and
   `@core/storage`. Raw `axios`, `fetch`, `react-native-mmkv`,
   `expo-secure-store`, `AsyncStorage`, and `@react-native-firebase/*` are banned
   in modules. Firebase goes through `@core/firebase` wrappers.
4. **Aliases only across layers** (`@core @modules @store @app @brand`). No
   `../../` reaching out of your module.
5. **Every screen renders inside `<Screen>`** (`@core/components`) — SafeArea +
   keyboard + scroll. Every list/detail uses `Loader` / `EmptyState` /
   `ErrorState` for the three states.
6. **State split — never mix:**
   - Server data (lists, details, anything fetched) → **TanStack Query**
     (`useQuery`/`useMutation`). Never put server responses in Redux. Never
     hand-roll `isLoading`/`error` — Query gives them.
   - App-wide client state (auth session, settings, selections) → **Redux
     Toolkit** slice. Add a `slice` to your module only for client state.
7. **Navigation lives in the module.** `routes.tsx` exports a
   `createNativeStackNavigator` for your screens; param types in `types.ts`.
   The RootNavigator mounts it from the registry — you don't touch RootNavigator.
8. **Theme + i18n only.** Colors/spacing/typography from `useTheme()` — no
   hardcoded values. All copy via `useTranslation()` keys in `@core/i18n`
   (typed). Add new keys to `src/core/i18n/resources/en.ts` (shared by all
   brands; no per-brand strings).

## Colors from a prototype — NEVER hardcode a hex in a screen

A prototype gives you hex colors. Do **not** paste them into screens. Map them:

1. **Map to an existing token first (do this ~90% of the time).** Most prototype
   colors are standard roles you already have in `useTheme().colors`:
   - button/link → `primary` (+ `onPrimary` for text on it)
   - text → `text` / `textMuted`
   - card/panel bg → `surface` / `surfaceMuted`; page bg → `background`
   - divider/outline → `border`
   - status → `success` / `error` / `warning` / `info`

   The prototype's green `#1A9E5E` becomes `theme.colors.success` — same color,
   but it adapts to dark mode + brand automatically.

2. **New SHARED, semantic color** (used across features, should be brandable +
   dark-mode aware) → add a token: name it in `ColorTokens`
   (`src/core/theme/types.ts`) and give it a light+dark value in `baseColors`
   (`src/core/theme/tokens.ts`). Then use `theme.colors.<name>`.
   `core/theme` is owner-reviewed — propose the token, don't invent many.
3. **True one-off, non-branded decorative color** (chart series, illustration
   tint — never themed) → a local `constants.ts` inside the feature. Rare.

> Default action: reuse an existing token. Add to `core/theme` only for a genuinely
> new shared color. A raw hex in a screen is always wrong.

## Prototype-driven modules — replicate the prototype EXACTLY

The token-mapping rule above is for building **without** a pixel-exact prototype.
When you're given a **complete HTML/design prototype to match 1:1** (the common
case here), fidelity wins — replicate it exactly:

> **⛔ THE METHOD — transcribe the CSS, do NOT eyeball.** The prototype's HTML/CSS is
> the literal spec. Build each screen **element by element**: find the element's exact
> CSS rule, then transcribe **every** property into the RN `StyleSheet` with the exact
> number — don't round, guess, or skip. A screen has hundreds of exact values
> (≈30 elements × ~10 props); eyeballing a render approximates them and silently leaves
> dozens wrong. Screenshots are for **final confirmation only**, never for deriving
> values. **Conversion traps:** unitless `line-height` → absolute px
> (`fontSize * 1.55`); `font-weight: 600` → the font FILE (`Inter_600SemiBold`), never
> `fontWeight`; `font-style: italic` → the italic font file; `padding: a b c` → explicit
> `paddingTop/Right/Bottom/Left`; RN `<Text>` has no default margin/line-height (set
> them); RN `flexDirection` defaults to **column**; `color-mix()` → precompute in
> `theme.ts`. **Done = every property traces back to a prototype CSS value; "looks
> close" is not done.** Full table in `CLAUDE.md` → "Building UI from a prototype".

- **Module-local `theme.ts`** holding the prototype's exact colors, font families,
  and radii (copied from its CSS `:root`) — see `src/modules/notify/theme.ts`. Use
  these instead of `useTheme()` for that module. (Trade-off accepted: a pixel-exact
  module does not auto-adapt to dark mode / other brands.)
- **Icons:** `react-native-svg` with the prototype's exact `<svg>` paths. NEVER use
  emoji as icon stand-ins — they render as the OS's colored glyphs and never match.
  See `src/modules/notify/components/icons.tsx`.
- **Fonts:** embedded natively via the `expo-font` plugin (`app.config.ts` +
  `assets/fonts/`); the same families are wired app-wide in `@core/theme`
  (`FONT_MAP`, `defaultTypography`: Inter / Instrument Serif / JetBrains Mono).
  Embedding is a native change → rebuild.
- **Press feedback on EVERY tappable** via `@core/components` `Touchable` (press
  scale + optional bg highlight, mirroring the prototype's `:active`/`:hover`). No
  bare `Pressable` with a static style.
- **Selection affordances match exactly:** always-visible checkbox/radio (not a mark
  only when selected); selected state persists when a sheet/picker reopens.
- **Native inputs:** native date/time + file pickers, not text inputs or mocks.
- **Cross-check the interaction details**, not just layout: empty/disabled states,
  counts, ordering, toggles, and selected/empty/press states — against the prototype.

> i18n note: shipped feature copy still goes through `useTranslation()` (rule 8).
> Prototype microcopy may start inline while iterating, but migrate to i18n before
> the feature is considered done.

## Components — reuse core first; promote only true generics

`@core/components` is a small, trusted set of shared PRIMITIVES, not a dumping
ground. Keep it lean so it stays trustworthy.

1. **Reuse before you build.** Before creating ANY component, search what already
   exists: run **`npm run components:list [term]`** (inventories `@core/components`
   AND every module's `components/`). If a core component fits, reuse it. Non-negotiable
   reuse: `Screen`, `Touchable`, `Button`, `Input`, `Modal`, `Loader`/`Skeleton`,
   `EmptyState`/`ErrorState`, `showToast`/`showAlert`/`showConfirm`, plus `@core/api`,
   `@core/storage`, theme tokens, and i18n.
2. **Not in core → build it LOCAL** in `modules/<feature>/components/`. Single-owner,
   isolated, fast to change. **This is the default.**
3. **Promote to `@core/components` only when** a SECOND module actually needs it, **or**
   it's an unmistakable module-agnostic primitive (Button/Input/Modal/Avatar/Badge/
   Spinner). Anticipation alone isn't enough: promoting later is cheap (move + export +
   review); promoting too early is expensive — you guess the shared API wrong → core
   churn + cross-module coupling.
4. **A core component must be module-agnostic** — no feature business logic, no
   module-specific types/props; styled via theme tokens. `@core` may NOT import from
   `@modules` (ESLint enforces it). If a component carries module logic, keep it local,
   or split: a generic shell in core + the module-specific wiring stays in the module.
5. **Promotion is additive + owner-reviewed** (`core/` is CODEOWNERS). You promote with
   TWO real use cases in hand, so design the shared props to fit both (or split) — and
   propose the move; don't unilaterally edit core.

> Discovery in a team: you can't import another module's internal component (boundaries
> block it), so reuse always goes through a reviewed core promotion — never silent
> coupling. `components:list` is what makes step 1's "search first" reliable; code review
> on `core/` (CODEOWNERS) is the backstop. Why not "put every new component in core"?
> Core bloats with one-module components, every change needs core-owner review (killing
> single-owner speed), and module types leak into the shared layer (a boundary
> violation). Lean core = trustworthy core.

## Other resources (images, icons, animations, strings, fonts)

**The isolation rule: LOCAL by default.** If a resource is used by only ONE feature,
keep it INSIDE that feature's folder. Then changing or replacing it can never affect
another feature (other modules can't even import your internals — only your
`index.ts`). Promote a resource to `core/` ONLY when 2+ features share it — and
`core/` is owner-reviewed (CODEOWNERS), so shared changes are controlled.

| Resource                       | Used by ONE feature → put it HERE (isolated)                                                                                      | Shared by many / app-wide → `core/`                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Text / strings**             | add under YOUR namespace in `@core/i18n` (`attendance.*`) — namespacing keeps it isolated; never edit another feature's namespace | shared keys like `common.*`, `errors.*` in `@core/i18n`                                                                          |
| **Images / icons / drawables** | `src/modules/<feature>/assets/` (import with a relative path inside the module)                                                   | `src/core/assets/` (owner-reviewed)                                                                                              |
| **Animations (Lottie, etc.)**  | `src/modules/<feature>/assets/`                                                                                                   | `src/core/assets/`                                                                                                               |
| **Colors**                     | (see above — map to a theme token)                                                                                                | `@core/theme` `baseColors`                                                                                                       |
| **Fonts**                      | — (fonts are app-wide)                                                                                                            | `.ttf` in `assets/fonts/`, embedded via `expo-font` plugin (`app.config.ts`) + `@core/theme` `FONT_MAP`; native change → rebuild |
| **Constants / config**         | `src/modules/<feature>/constants.ts`                                                                                              | `@core/...`                                                                                                                      |

Rules of thumb:

- **Don't touch another feature's files or namespace.** Your change must stay inside
  your module (or be an additive, owner-reviewed core change).
- **App-wide / brand assets** (app icon, splash) are NOT feature resources — they live
  in `brands/<id>/` (build-time). See README.
- Need a new library for a resource type (e.g. `lottie-react-native`)? That's a
  shared/core decision — raise it, don't add it inside a module ad-hoc.

## Patterns (copy from the reference modules)

- **Service** (`services/<name>Api.ts`): thin wrappers over `api.get/post/...`.
  Typed request + response. No logic.
  - **Different base URL** (a module's own backend / a Lambda)? Don't add it to
    `environments.ts`. Bind a scoped client locally — same instance, so token +
    global errors still apply:
    ```ts
    import { apiFor } from '@core/api';
    import { pickByEnv } from '@core/config/env';
    const be = apiFor(pickByEnv({ staging: 'https://x-staging', production: 'https://x' }));
    export const xApi = { list: () => be.get('/items') };
    ```
    `environments.ts` only holds the DEFAULT `apiBaseUrl`; per-module URLs live in
    the module (env-aware via `pickByEnv`). Scales to any number of modules.
- **Query hook** (`hooks/use<Name>.ts`): colocated query keys + `useQuery`/
  `useMutation`; mutations `invalidateQueries` the affected keys.
- **Slice** (`store/slice.ts`): client state only; export a localized typed
  selector `select<Name>State(state)`.
- **Store access**: import `useAppDispatch`/`useAppSelector` and `RootState` from
  **`@store/hooks`** — NOT `@store`. (`@store` builds the store from the module
  registry, so importing it from a module creates a require cycle. `@store/hooks`
  is cycle-safe.)
- **Screen**: `if (isLoading) <Loader/>; if (isError) <ErrorState error onRetry/>;
if (empty) <EmptyState/>; else content` — all inside `<Screen>`.
- **Form**: `useState` per field + `runValidators(value, [required, ...])` from
  `@core/utils`; translate the returned `ValidationKey`; submit via `useMutation`.
  Client-side field validation is inline; API failures are handled globally (below).

## Errors are GLOBAL — don't handle API errors per screen

Every failed `useQuery`/`useMutation` is normalized to an `ApiError` and shown
**automatically** as a global popup (themed alert + OK) — you write nothing.

- `401` / invalid-token → no popup; the app **redirects to Login** automatically.
- This backend returns HTTP 200 with the real code in the body (`{status:422}`);
  the core api client already converts that to an `ApiError`. Never read raw codes.
- **Opt out** (handle inline instead of the popup) by tagging the call:
  `useQuery({ queryKey, queryFn, meta: { silent: true } })` — then render your own
  `<ErrorState error onRetry />`. Use this rarely; the global popup is the default.

## Firebase — one seam, `@core/firebase`, no duplication

All Firebase (FCM messaging, Crashlytics, Firestore read/write/**listen**) is defined
ONCE behind typed wrappers in `src/core/firebase`. Modules call
`firebase.<service>.<method>()` from `@core/firebase`; importing a
`@react-native-firebase/*` SDK inside a module is **banned by ESLint**. Any
Firestore/Firebase task — in any module, by any developer — uses this seam. There is
exactly one implementation of each Firebase concern; never add a second call path.

- **Firestore**: `getDoc / setDoc / deleteDoc / queryCollection` (one-shot) +
  `onDoc / onCollection` (real-time listeners → return the unsubscribe from the effect
  cleanup).
- **Crashlytics**: tracks **fatal crashes + ANRs only** (automatic). Non-fatal reporting
  is intentionally OFF — `logger.error` logs but does not forward to Crashlytics; don't
  add `recordError` calls. `setUserId` is wired once in `RootNavigator`.
- **Messaging**: `requestPermission / getToken / onMessage`.
- **Need a method the wrapper lacks?** Extend the seam (interface in `types.ts` → real
  impl in `*.rnfb.ts` with the lazy-require guard → no-op in the stub). Don't reach
  around it.

Console setup (Android + iOS), where the per-brand `google-services.json` /
`GoogleService-Info.plist` go, and full usage examples: **`FIREBASE.md`**.

## Loading states — one standard loader, follow it in every module

Use the shared `@core/components` loaders. **Never** build a per-module loader/overlay
or a bare `ActivityIndicator`. Two surfaces only — don't confuse them:

1. **List / initial fetch (and detail "landing" fetch)** → the INLINE `<Loader>`,
   rendered **inside the body, below the header** (the header must stay visible while
   loading). Always pass a module-specific `label` ("Loading courses…", "Loading lesson
   plans…") and the navy `color`:

   ```tsx
   {loading ? (
     <View style={[styles.body, { alignItems: 'center', justifyContent: 'center' }]}>
       <Loader label="Loading courses…" color={colors.primary} />
     </View>
   ) : ( /* content */ )}
   ```

   - The label font is **serif** (Instrument Serif) — `<Loader>` already applies the
     registered `InstrumentSerif_400Regular` by default, so **do NOT pass a `labelStyle`
     font override**. (Module `fonts.serif` tokens use a hyphen PostScript name like
     `InstrumentSerif-Regular` that is NOT registered on Android → it would fall back.)
     `color` = the module's navy `primary` (`#2D3B5F`).
   - Do NOT use a modal overlay for list/landing loads — the header has to remain on screen.

2. **Blocking action** (AI generate, save-then-navigate) → the modal `<LoadingOverlay
visible label />` with contextual text ("Generating…", "Saving…"). This one dims the
   screen on purpose; reserve it for actions the user must wait on.

**Buttons:** show busy state via the `loading` prop (in-button spinner, button disabled) —
no separate overlay. **Pagination:** small footer spinner. **Pull-to-refresh:** native
`RefreshControl` (never an overlay). Spinner/label color = `primary` (navy), set once in
`@core/theme`.

### Skeleton vs `<Loader>` — which loading affordance

**Default is `<Loader>`.** Reach for `Skeleton` (`@core/components`) ONLY for the **first
paint** of a screen whose layout is known and content-shaped. A screen uses **either** a
skeleton **or** a `<Loader>` for its initial load — never both.

**Use `Skeleton` when ALL hold:**

1. It's the **initial fetch** of a screen/section (not a refetch, not pagination).
2. The result has a **known, stable layout** (profile card, list of cards/rows, dashboard
   tiles) — so the skeleton mirrors it and there is **no layout shift** when data lands.
3. The surface is **content-heavy / above-the-fold** — a structured placeholder reads
   better than a centered spinner.

→ Compose the core `<Skeleton>` blocks into a **screen-shaped** placeholder that mirrors
real paddings / sizes / row-count (a `…Skeleton` component in the module). Keep the
header/chrome visible (same as the Loader rule).

**Use `<Loader>` (default) when ANY hold:** refetch / background refresh / pull-to-refresh
(`RefreshControl` — never swap on-screen content for skeletons); pagination (footer
spinner); blocking action (`<LoadingOverlay>`); unknown/variable result shape; quick or
secondary fetches; modals/sheets; or a small inline area where one placeholder block looks
odd.

**Skeleton usage rules:** mirror the real layout (same paddings, card sizes, ~page-size
rows) → zero layout jump; put the screen-shaped skeleton **in the module** (compose the
core `<Skeleton>` primitive — never hand-roll module-local shimmer); the **error** path
still uses the standard error state + retry (skeleton is success-pending only).

**Decision line:** _known, content-shaped first-load → a skeleton that mirrors the layout;
everything else (refetch, pagination, blocking, unknown shape, modals) → `<Loader>` /
`<LoadingOverlay>`._

## Registering a module

1. `npm run module <name>` (scaffolds the layout above).
2. Add it to `src/modules/index.ts` (`ALL_MODULES`).
3. Add its route to `src/app/navigation/types.ts` (`RootStackParamList`).
4. Add its id to the brand's `flavorConfig.enabledModules` to ship it.

## Native code is generated — never hand-edit it

`android/` and `ios/` are output of `expo prebuild` (gitignored). Editing
`build.gradle` / `AndroidManifest.xml` / `Info.plist` directly is pointless — the
next `prebuild --clean` wipes it. Need a native change? Put it in `app.config.ts`
(`plugins`, `android`, `ios`, permissions) or a config plugin under `plugins/`.
White-labeling uses the `APP_BRAND` brand system, **not** Gradle `productFlavors`.
