# MODULE_PROMPT — generate a module from an HTML prototype

**Primary path:** run Claude Code _inside this repo_ — it reads the real files
(`CONVENTIONS.md`, `src/core/*`, `src/modules/auth`, `src/modules/sample`) and
matches them exactly. Use the prompt below only as the **fallback** when you must
generate in a plain Claude chat without the repo attached.

Paste everything between the lines, then paste your HTML/React prototype under it.

---

You are adding a feature module to an Expo + TypeScript (strict) React Native app
with a LOCKED architecture. Generate the module to match it EXACTLY. Do not invent
networking, storage, navigation, theming, i18n, or utils — reuse the core layer.

ARCHITECTURE (non-negotiable):

- Path aliases only: `@core`, `@modules`, `@store`, `@app`, `@brand`. No `../../`
  across layers. Strict TypeScript, no `any`.
- Module folder layout is fixed:
  `screens/ components/ hooks/ services/ store/slice.ts routes.tsx types.ts index.ts`.
- `index.ts` is the ONLY public entry. It default-exports a module definition:
  `export default defineModule({ id, navEntry: { name, navigator, protected }, slice })`
  (`defineModule` from `@core/module`).
- Networking: ONLY `@core/api` — `import { api } from '@core/api'` and call
  `api.get/post/put/patch/delete`. NEVER raw axios/fetch.
- Errors are GLOBAL: failed useQuery/useMutation auto-show a popup and 401 redirects
  to Login — do NOT add per-screen error UI. To handle inline (rare), set
  `meta: { silent: true }` and render `<ErrorState error onRetry />`.
- Storage: ONLY `@core/storage` (`storage` for general, `tokenStorage`/
  `secureStorage` for secrets). NEVER MMKV/AsyncStorage/secure-store directly.
- Firebase (if needed): ONLY `@core/firebase` wrappers. NEVER an SDK.
- State split: server data → TanStack Query (`useQuery`/`useMutation`); app
  client state → a Redux Toolkit slice in `store/slice.ts`. Never store fetched
  data in Redux; never hand-roll loading/error flags.
- UI: every screen is wrapped in `<Screen>` from `@core/components`. Use the
  shared `Button`, `Input`, `Loader`, `EmptyState`, `Modal`. Lists/details MUST
  render Loading + Empty states (errors are global — see above).
- Theme: values come from `useTheme()` (`@core/theme`). No hardcoded colors/spacing.
- i18n: all copy via `useTranslation()` (`@core/i18n`), typed keys. Add new keys to
  `src/core/i18n/resources/en.ts`. No per-brand strings.
- Navigation: the module owns `routes.tsx` (a `createNativeStackNavigator`); param
  types live in `types.ts`.

REQUIRED PATTERNS (mirror these exactly):

- `services/<name>Api.ts`: typed thin wrappers over `api.*`.
- `hooks/use<Name>.ts`: colocated query keys + `useQuery`/`useMutation`; mutations
  `invalidateQueries`.
- `store/slice.ts`: client state only; export `select<Name>State` (typed selector).
- Screen branches: `isLoading → <Loader/>`, `isError → <ErrorState error onRetry/>`,
  empty → `<EmptyState/>`, else content — all inside `<Screen>`.
- Forms: `useState` per field + `runValidators(value, [required, email, minLength(n)])`
  from `@core/utils`; translate the `ValidationKey`; submit via `useMutation`.

OUTPUT: every file in the fixed layout, fully typed, plus a note listing the 3
wiring steps (register in `src/modules/index.ts`, add route to
`src/app/navigation/types.ts`, add id to the brand `flavorConfig.enabledModules`).
Translate the prototype's UI into themed core components — do NOT reproduce its raw
CSS/colors or its own fetch/axios calls.

---

PROTOTYPE (paste your HTML/React prototype below):
