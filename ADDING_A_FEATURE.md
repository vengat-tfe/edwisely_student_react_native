# Adding a Feature — the exact playbook

**Read this every time you build a new feature. Follow it top to bottom.**

You don't need to understand the whole codebase. You need two inputs and four
steps. If you do them in order, your feature will match the architecture, pass the
checks, and merge cleanly. That's the whole point of this doc.

---

## What is a "feature"?

In this app, **one feature = one folder under `src/modules/`**. Everything that
feature needs (its screens, its API calls, its state, its navigation) lives inside
that one folder. Nothing leaks out.

Two finished examples are already in the repo — **study them, they are your
templates**:

- `src/modules/auth/` — a login form (validation + a "write" API call).
- `src/modules/sample/` — a **list → detail → create/edit** flow (the most common
  shape). **If your feature shows a list of things, copy this one.**

> Mental model: `src/core/` is the shared **toolbox** (buttons, inputs, networking,
> theme, translations) built once for everyone. You **assemble a feature from the
> toolbox** — you never rebuild the toolbox.

---

## Before you start — gather your 2 inputs

You cannot build a feature without these. Get them ready first:

1. **The prototype** — the HTML/React design of the screens (the file, a link, or
   the code).
2. **The API details** — for each screen, the endpoints it uses. For every endpoint
   you need: **method + path + request body + response shape**. Example of what
   "API details" looks like:

   ```
   GET   /attendance              → [{ id, studentName, status, date }]
   GET   /attendance/:id          → { id, studentName, status, date, note }
   POST  /attendance              ← { studentName, status, date }   → { id, ... }
   ```

If your API doc is missing request/response shapes, **ask the backend dev before
starting** — you'll need them for the types.

### 📦 How to provide the API details (Postman / Swagger / list)

For a big feature (10+ endpoints) you don't hand-type everything. Give it in one of
these formats — best to acceptable:

| Format                                                                 | How to hand it over                                                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 🥇 **OpenAPI / Swagger** (`swagger.json` / `.yaml`)                    | Best — has exact types, required fields, enums. Drop the file in the repo. |
| 🥈 **Postman collection WITH saved example responses**                 | Excellent. Export the collection `.json` and drop it in the repo.          |
| 🥉 Postman (requests only) **+ one sample response JSON per endpoint** | Good — just include the responses.                                         |
| Plain markdown list/table                                              | Fine for small features.                                                   |

**The one thing that's easy to forget: include a sample SUCCESS RESPONSE for every
endpoint.** The response shape becomes your `types.ts` — without it, types are guesses.
(In Postman: use "Save Response" / Examples so the export carries responses.)

For each endpoint I need: **method + full path (mark path params like `/x/:id`) +
request body + a sample response + any query params.**

Flag these too — they make the types correct:

- **Enums** → "`status` is `present` / `absent` / `late`" → I generate a union type, not `string`.
- **Optional / nullable** fields → "`note` may be null/missing".
- **Pagination** → the list wrapper, e.g. `{ data: [...], page, total }`.
- **Screen → API map** → one line like "List uses `GET /attendance`; Form uses `POST`/`PUT` /attendance" so each screen is wired to the right call.

**Handing it over:**

- _Claude Code (in repo):_ drop `attendance.postman_collection.json` (or `swagger.json`)
  anywhere in the project and say "API details are in that file." Claude reads it directly.
- _Plain Claude chat:_ paste the collection/endpoints under the `MODULE_PROMPT.md` prompt.

> No backend yet? Skip all this and use **"NO API YET"** (see the next section) — but
> still note the data each screen shows, so the inferred types are close.

### 🔌 No API yet? Build with fake data (and swap later in 5 minutes)

Very common: you have the prototype but the backend isn't ready. **That's fine —
don't wait.** Build the whole feature now against **fake static data**, and replace
it with the real API later by editing **one file**.

The golden rule that makes the later swap trivial:

> **Fake data lives ONLY inside `services/<name>Api.ts`.** The function names and
> their return types are the _real_ contract (you derive them from the prototype).
> Only the function _bodies_ are fake — they return static data instead of calling
> the network.

Why this works: your screens and hooks call `attendanceApi.list()` and get a typed
`Promise` back — **they cannot tell it's fake**. So when the backend is ready you
edit only the service file; screens, hooks, and types never change.

What "fake" looks like (note the banner + real types + a small delay so the Loading
state still shows):

```ts
// services/attendanceApi.ts
import type { AttendanceItem, AttendanceInput } from '../types';

// 🔧 FAKE API — replace each body with a real `api.get/post(...)` call when the
// backend is ready. Do NOT change the function names or return types.
const FAKE: AttendanceItem[] = [
  { id: '1', studentName: 'Asha', status: 'present', date: '2026-06-01' },
  { id: '2', studentName: 'Ravi', status: 'absent', date: '2026-06-01' },
];
const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), 400));

export const attendanceApi = {
  list: (): Promise<AttendanceItem[]> => delay(FAKE),
  detail: (id: string): Promise<AttendanceItem> => delay(FAKE.find((x) => x.id === id) ?? FAKE[0]!),
  create: (input: AttendanceInput): Promise<AttendanceItem> =>
    delay({ id: String(FAKE.length + 1), ...input }),
};
```

Later, the real version is the same shape — only the bodies change:

```ts
import { api } from '@core/api';
export const attendanceApi = {
  list: () => api.get<AttendanceItem[]>('/attendance'),
  detail: (id: string) => api.get<AttendanceItem>(`/attendance/${id}`),
  create: (input: AttendanceInput) => api.post<AttendanceItem>('/attendance', input),
};
```

Tips while on fake data:

- Still write `types.ts` from the prototype — that **is** your API contract; share it
  with the backend dev so they build to match.
- To test the **Empty** state, return `delay([])`. To test the **Error** state,
  `return Promise.reject(new Error('fake'))`.
- Search the repo for `FAKE API` to find every place to replace when the API lands.

---

## The 4 steps (overview)

```
STEP 1  Scaffold the empty folder      →  one command
STEP 2  Build the feature              →  hand prototype + API to Claude Code
STEP 3  Turn the feature on            →  3 tiny edits
STEP 4  Verify & run                   →  three checks + open the app
```

Total hands-on time is small. Claude does the heavy lifting in Step 2; your job is
to give it the right inputs and verify the result.

---

## STEP 1 — Scaffold the empty folder

Pick a **short, lowercase, kebab-case** name (e.g. `attendance`, `lesson-plans`,
`reports`). Then run:

```powershell
npm run module attendance
```

This creates `src/modules/attendance/` with every standard file already in place,
so you never write boilerplate or guess the layout:

| File                               | What you put in it                                               |
| ---------------------------------- | ---------------------------------------------------------------- |
| `types.ts`                         | Your data shapes (from the API doc) + the screen route params    |
| `services/attendanceApi.ts`        | One function per API endpoint (uses the shared API client)       |
| `hooks/useAttendance.ts`           | Data fetching/saving (TanStack Query)                            |
| `screens/AttendanceListScreen.tsx` | A screen (you'll add more, from the prototype)                   |
| `store/slice.ts`                   | Local UI state only — **delete it if your feature has none**     |
| `routes.tsx`                       | Lists this feature's screens                                     |
| `index.ts`                         | The feature's "front door" — the only file other code may import |
| `components/`                      | Small pieces used only inside this feature                       |

**Do not rename these folders or move files around.** Every feature looks identical
on purpose — so any teammate can read any feature.

---

## STEP 2 — Build the feature (Claude does this; you give the inputs)

This is where your **prototype + API doc** turn into real screens.

### ✅ Primary way — Claude Code, inside this repo (recommended)

Open Claude Code in this project and paste the prompt below, filling the 3 blanks.
Because Claude Code can read the actual files, it will copy the exact patterns from
`sample`/`auth` and follow `CONVENTIONS.md` automatically.

```
I'm building the "<FEATURE-NAME>" feature. I already ran `npm run module <FEATURE-NAME>`,
so the folder src/modules/<FEATURE-NAME>/ exists.

INPUT 1 — Prototype:
<paste the HTML/React prototype, or give the file path>

INPUT 2 — API details (method, path, request body, response shape):
<paste endpoints, OR give a file path to a Postman/Swagger export in the repo,
 OR write exactly: "NO API YET">
<also note: any enums, nullable/optional fields, pagination, and which screen uses which endpoint>

Build it to EXACTLY match this repo. Specifically:
- Read CONVENTIONS.md. Copy the patterns from src/modules/sample (list/detail/create-edit)
  and src/modules/auth (form + validation + mutation).
- Fill in the scaffolded files:
  - types.ts           → request/response types from the API details (or inferred from the
                          prototype if "NO API YET") + the StackParamList.
  - services/<name>Api.ts → one typed function per endpoint, using @core/api `api` ONLY.
       IF this module's APIs use a DIFFERENT base URL (its own backend / a Lambda): bind a
       scoped client at the top —
         const be = apiFor(pickByEnv({ staging: '...', production: '...' }));
       (apiFor from @core/api, pickByEnv from @core/config/env) and use be.get/be.post. Do NOT
       add the URL to environments.ts.
       IF "NO API YET": implement each function with FAKE static data instead of a network
       call — keep the SAME function names + return types, add a `// 🔧 FAKE API` banner and
       a small 400ms delay so Loading shows. (See "No API yet?" in this doc.) Later the swap
       is just changing the bodies to api.get/post(...). Put fake data ONLY in this file.
  - hooks/use<Name>.ts  → useQuery for reads, useMutation for writes; mutations invalidate
                          the right query keys.
  - screens/*           → rebuild the prototype UI with core components only
                          (<Screen>, Button, Input, Loader, EmptyState, ErrorState),
                          styled via useTheme(); every text via useTranslation().
                          Add any new wording to src/core/i18n/resources/en.ts.
  - store/slice.ts      → ONLY local UI state (selections/toggles). Delete it if none.
  - routes.tsx          → register every screen.
- Lists/details must show Loading + Empty states (<Loader/>, <EmptyState/>). API
  errors are GLOBAL (auto popup; 401 -> Login) — do NOT add per-screen error UI
  unless you set meta:{silent:true}. Forms validate with runValidators from @core/utils.
- Do NOT use raw fetch/axios/AsyncStorage/MMKV, and do NOT invent your own
  components, networking, or utils — reuse core.
- Then WIRE IT ON (Step 3 below): add to src/modules/index.ts, add its route to
  src/app/navigation/types.ts, and add its id to brands/<active-brand>/flavor.config.ts
  enabledModules.
- Finally run `npm run typecheck`, `npm run lint`, `npm test` and fix anything that fails.
```

### 🟡 Fallback — plain Claude chat (no repo attached)

If you can't use Claude Code in the repo, open `MODULE_PROMPT.md`, paste its whole
contents into a Claude chat, then paste your prototype and API details under it.
Copy the generated files into your scaffolded folder.

### The non-negotiable rules your feature MUST follow

(Claude follows these from CONVENTIONS.md, but **you verify them in review**:)

1. **Data from the server → TanStack Query** (`useQuery`/`useMutation`). Never store
   fetched data in Redux. Never write your own `isLoading`/`error` flags — Query
   gives them to you.
2. **Local UI state → Redux slice** (a selected tab, a toggle). Only if you need it.
3. **All networking → `@core/api`** (`api.get/post/...`). Never `fetch`/`axios`.
4. **Every screen is wrapped in `<Screen>`** and shows **Loading / Empty** states
   for lists and details. (Error UI is global — see rule 7.)
5. **UI from core components** (`Button`, `Input`, `Loader`, etc.), **colors/spacing
   from `useTheme()`**, **all text from `useTranslation()`**. No hardcoded colors or
   strings.
6. **Other features import yours only through `index.ts`** — never reach into
   another feature's inner files.
7. **API errors are GLOBAL — don't handle them per screen.** Any failed
   `useQuery`/`useMutation` auto-shows a popup (OK); `401` auto-redirects to Login.
   You write nothing. Only to handle one inline, tag it `meta: { silent: true }`
   and render `<ErrorState error onRetry />` yourself (rare). Client-side form
   validation stays inline via `runValidators`.
8. **If you were given a prototype, match it 1:1** (see `CONVENTIONS.md` →
   "Prototype-driven modules"): exact colors + fonts in a module-local `theme.ts`,
   **SVG icons via `react-native-svg` (never emoji)**, press feedback on every
   tappable (`@core/components` `Touchable`), **always-visible** selection
   checkboxes/radios that persist on reopen, and native date/time + file pickers.
   Replicate interaction states (press/empty/disabled/selected), not just layout.

If a rule is broken, `npm run lint` fails. That's by design — it keeps every
feature consistent.

---

## STEP 3 — Turn the feature on (3 tiny edits)

A scaffolded feature is invisible until you register it. Three edits. (Claude can do
these in Step 2; here's exactly what they are so you can do or verify them.)
Example feature = `attendance`.

**Edit 1 — register it** in `src/modules/index.ts`:

```ts
import attendanceModule from '@modules/attendance'; // ← add
import authModule from '@modules/auth';
import sampleModule from '@modules/sample';

export const ALL_MODULES: ModuleDefinition[] = [authModule, sampleModule, attendanceModule]; // ← add
```

**Edit 2 — add its route** in `src/app/navigation/types.ts`:

```ts
import type { AttendanceStackParamList } from '@modules/attendance'; // ← add

export type RootStackParamList = {
  auth: NavigatorScreenParams<AuthStackParamList>;
  sample: NavigatorScreenParams<SampleStackParamList>;
  attendance: NavigatorScreenParams<AttendanceStackParamList>; // ← add
};
```

**Edit 3 — ship it in your brand** in `brands/<your-brand>/flavor.config.ts`:

```ts
enabledModules: ['auth', 'sample', 'attendance'],   // ← add your feature's id
```

> **Protected vs public:** open `src/modules/attendance/index.ts`. `protected: true`
> (the default) means the feature appears **only after login**. Set `false` only for
> screens a logged-out user should see.

---

## STEP 4 — Verify & run

Run the three checks. **All must pass before you push:**

```powershell
npm run typecheck     # types are correct
npm run lint          # architecture rules respected
npm test              # tests pass
```

Fix anything that fails (or ask Claude to). Then open the app:

```powershell
npm run brand:switch edwisely   # if fresh clone OR you edited brands/<id>/ (syncs current-brand)
npm start                       # then reload the app
```

Log in → your feature is there (it's `protected: true`). Tap through it.

> Changed only JS/TS? No rebuild needed — just reload. (You only re-run
> `expo prebuild` for native/config changes — see `LOCAL_BUILD.md`.)

> **`@brand` resolves to the gitignored `current-brand/`.** After a fresh clone, or
> after editing anything in `brands/<id>/` (enabledModules, collegeIds, colors), run
> `npm run brand:switch <brand>` or the app runs with stale brand config.

### Committing your work

Commit messages are **freeform** (no Conventional-Commits prefix required). A
`pre-commit` hook still runs `lint-staged` (eslint + prettier on staged files).

```powershell
git add -A
git commit -m "Add <feature> module"
git push
```

> Hooks need `node` on PATH. GUI git clients (GitHub Desktop) don't inherit it, so a
> per-machine `~/.config/husky/init.sh` adds Node to PATH (`export PATH="/c/Program Files/nodejs:$PATH"`
> on Windows). If a hook still 127-fails in the GUI, add that file or commit from the terminal.

---

## Definition of Done — checklist

Copy this into your PR description and tick every box:

- [ ] `npm run module <name>` used (standard folder layout, not hand-made)
- [ ] `types.ts` matches the API doc shapes (or shapes inferred from the prototype)
- [ ] `services/<name>Api.ts` uses `@core/api` only — no raw fetch/axios
- [ ] (if no API yet) fake data is ONLY in `services/<name>Api.ts`, marked `🔧 FAKE API`,
      with real function names + return types — and a ticket exists to swap it later
- [ ] reads use `useQuery`, writes use `useMutation` (no server data in Redux)
- [ ] API errors left to the GLOBAL popup (no per-screen error UI unless `meta:{silent:true}`)
- [ ] every screen wrapped in `<Screen>`; lists/details show Loading + Empty states
- [ ] UI uses core components + `useTheme()`; all text via `useTranslation()`
- [ ] new wording added to `src/core/i18n/resources/en.ts`
- [ ] registered in `src/modules/index.ts`
- [ ] route added to `src/app/navigation/types.ts`
- [ ] id added to the brand's `enabledModules`
- [ ] `npm run typecheck` ✅ `npm run lint` ✅ `npm test` ✅
- [ ] ran the app and clicked through the feature

---

## Common mistakes (and the fix)

| Mistake                                                   | Fix                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Feature doesn't appear in the app                         | You missed Step 3 — add it to `enabledModules` (and you must be logged in if `protected: true`) |
| `lint` error about `axios`/`fetch`/`AsyncStorage`         | Use `@core/api` and `@core/storage` instead                                                     |
| `lint` error about importing another feature's inner file | Import only from `@modules/<that-feature>` (its `index.ts`)                                     |
| Hardcoded colors or English text in a screen              | Use `useTheme()` for colors, `useTranslation()` for text                                        |
| Put API results into a Redux slice                        | Move them to a `useQuery` hook; Redux is for local UI state only                                |
| Two features have the same `slice.name`                   | Slice names must be unique — name it after your feature                                         |
| `typecheck` error on the route param                      | Your `<Name>StackParamList` in `types.ts` must match the screens in `routes.tsx`                |
| Fake data scattered in screens/hooks                      | Keep it ONLY in `services/<name>Api.ts` so the real-API swap is one file                        |
| Can't find what to replace when API is ready              | Search the repo for `FAKE API` — every spot is marked                                           |

---

## Mini-glossary (plain English)

- **Module / feature** — a folder under `src/modules/` containing one feature.
- **Barrel (`index.ts`)** — a feature's public "front door"; the only file others import.
- **Query (TanStack Query)** — how we fetch/cache server data; gives loading/error for free.
- **Slice (Redux Toolkit)** — a small box of local app state (e.g. a selected item).
- **`<Screen>`** — the wrapper every screen uses (safe area + keyboard + scroll).
- **`useTheme()`** — gives you the brand's colors/spacing so screens match the brand.
- **`useTranslation()` / `t('...')`** — turns a key into text; keeps all wording in one place.
- **Prebuild** — regenerates the native `android/ios` projects; only needed for native/config changes.

When in doubt, **open `src/modules/sample/` and copy how it does the thing you need.**
That module exists to be your reference.
