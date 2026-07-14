# Edwisely Student V2 — white-label base foundation

A strictly-typed Expo + React Native foundation built to scale to **100+ brand
flavors** and **50+ feature modules** with a team working in parallel. The
architecture is enforced by tooling (ESLint boundaries, typed config, CODEOWNERS)
so every developer — and every Claude-generated module — stays consistent.

## Stack

Expo (prebuild + dev client + EAS) · TypeScript strict · React Navigation ·
Redux Toolkit (client state) + TanStack Query (server state) · axios · MMKV +
expo-secure-store · NetInfo · keyboard-controller · react-native-permissions ·
i18next · ESLint + Prettier + Husky + commitlint + eslint-plugin-boundaries ·
babel-plugin-module-resolver · plop · Jest + RNTL.

## Layout

```
src/
  app/          navigation host + providers (owner-reviewed)
  core/         shared foundation: api, storage, theme, hooks, components,
                utils, i18n, firebase seam, config (owner-reviewed)
  modules/      one folder per feature, single-owner (auth, sample = references)
  store/        RTK store + dynamic root reducer
brands/         per-brand config + assets (default = template, edwisely = active)
current-brand/  gitignored copy of the active brand (what @brand resolves to)
plop-templates/ module scaffold
```

## Setup

```bash
npm install
cp .env.example .env            # set APP_BRAND (default: edwisely)
npm run brand:switch edwisely   # generates current-brand/
npm run prebuild                # generate native projects
npm run android                 # or: npm run ios
```

Quality gates: `npm run typecheck` · `npm run lint` · `npm test`. Husky runs
lint-staged + commitlint on commit (Conventional Commits).

> ⚠️ **`android/` and `ios/` are GENERATED — never hand-edit them.** They are
> gitignored output of `expo prebuild` (Continuous Native Generation). Any manual
> change to `android/app/build.gradle`, `AndroidManifest.xml`, `Info.plist`, etc.
> is **wiped on the next `prebuild --clean`**. Persist native changes through
> `app.config.ts` or a **config plugin** (see "Native customization" below).
> In particular: do NOT add Gradle `productFlavors` by hand — white-labeling is
> done by the `APP_BRAND` brand system, not Gradle flavors (see below).

---

## How to add a NEW MODULE

> 👉 **Building a feature? Follow [`ADDING_A_FEATURE.md`](./ADDING_A_FEATURE.md)** —
> the exact step-by-step playbook (scaffold → build from your prototype + API doc →
> wire on → verify). Written for every developer to follow exactly. The summary below
> is just the gist.

> **Primary path — Claude Code in this repo.** Open Claude Code here and ask it to
> build the module from your HTML prototype. It reads `CONVENTIONS.md` and the
> `auth`/`sample` modules directly, so the output matches the architecture with no
> drift. This is the recommended path.
>
> **Fallback path — plain Claude chat.** If you can't attach the repo, paste
> `MODULE_PROMPT.md` followed by your prototype into a Claude chat.

Either way, scaffold and wire it:

```bash
npm run module <name>     # e.g. npm run module attendance
```

This generates the exact module layout (byte-identical every time). Then:

1. Register it in `src/modules/index.ts` (`ALL_MODULES`).
2. Add its route to `src/app/navigation/types.ts` (`RootStackParamList`).
3. Add its id to the brand's `flavorConfig.enabledModules` to ship it.

Build the screens following `CONVENTIONS.md` (server state → TanStack Query,
client state → RTK slice, every screen in `<Screen>` with Loading/Empty/Error,
networking via `@core/api`, copy via `@core/i18n`, styling via `useTheme()`).
ESLint will reject anything that breaks the layering or reaches for raw
networking/storage.

## How to add a NEW BRAND FLAVOR

> 📄 **Generating an installable build for a brand (with Android Studio / Xcode)?**
> Follow [`NEW_BRAND_BUILD.md`](NEW_BRAND_BUILD.md) — a single self-contained runbook:
> create the brand → set brand + environment → build in Android Studio & Xcode.

1. Copy the template: `cp -r brands/default brands/<brandId>`.
2. Edit `brands/<brandId>/native.json` — **build-time** values (app name, bundle
   id, scheme, versions, icon/splash paths). The app NAME is a native value here,
   not in flavorConfig. (`native.ts` next to it just type-checks the JSON — leave
   it; `app.config.ts` reads the `.json` because Node can't `require` a `.ts` at
   config-eval time.)
3. Replace `brands/<brandId>/assets/` with real `icon.png`, `splash.png`,
   `adaptive-icon.png` (1024×1024).
4. Edit `brands/<brandId>/flavor.config.ts` — **runtime** values (theme tokens
   light+dark, `enabledModules`, `apiBaseUrl`, `featureFlags`). No copy/strings
   here (translations are shared in `@core/i18n`).
5. Switch to it: `npm run brand:switch <brandId>` (or set `APP_BRAND=<brandId>`).
6. Build it:
   - **Cloud:** `APP_BRAND=<brandId> eas build --profile production`. EAS
     regenerates `current-brand/` via the `eas-build-post-install` hook. The 3 EAS
     profiles are parameterized by `APP_BRAND` — there is **no per-brand profile**.
   - **Local:** native folders are brand-specific, so regenerate them when you
     switch brands:
     ```bash
     npm run brand:switch <brandId>
     # PowerShell:
     $env:APP_BRAND="<brandId>"; npx expo prebuild --clean; npm run android
     # bash/zsh:
     APP_BRAND=<brandId> npx expo prebuild --clean && npm run android
     ```
     `--clean` wipes the previous brand's `android/`+`ios/` so a stale
     `app_name`/bundle id can't leak into the new build.

## Generating a build (brand + env) — the 2-step rule

Both the **brand** (`APP_BRAND`) and the **backend env** (`APP_ENV` = `staging` |
`production`) are build-time selectors. `npm run flavor` sets **both at once** — it copies
`brands/<brand>/ → current-brand/` **and** writes `APP_BRAND`/`APP_ENV` into `.env`. Because
`.env` is read by Metro, `expo prebuild`, **and Xcode's `expo export:embed`**, every build
path (CLI or Xcode Archive) picks up the same flavor — no `export`/`set`/`$env:` prefixes,
no per-OS shell syntax.

**Every build = 2 steps:**

```bash
# 1. select the flavor (re-run only when switching brand or env)
npm run flavor alliance production      # or: edwisely staging, …
npm run flavor:show                     # optional — prints the active brand + env

# 2. build (no APP_BRAND/APP_ENV prefix needed — .env carries them)
npx expo prebuild --clean               # regenerate native projects for the flavor
npm run ios          # or  npm run android           (dev)
# iOS release: open ios/<AppName>.xcworkspace → Product ▸ Archive
# Android release: cd android && ./gradlew assembleRelease   (or bundleRelease)
```

- **Fresh clone:** `.env` doesn't exist yet → run `npm run flavor <brand> <env>` **before
  your first build**, or it defaults to `edwisely` / `staging`.
- **EAS / cloud:** unaffected — the brand/env come from the profile `env` (see the EAS
  step above), not from `.env`.
- **Windows:** the `flavor` scripts are plain Node, so `npm run flavor …` works identically
  on macOS and Windows (the old `set`/`$env:`/`APP_BRAND=…` prefixes are no longer needed).

## Build-time vs runtime

- **Build-time (needs `prebuild` + native rebuild):** app name, bundle id, icons,
  splash, scheme → `brands/<id>/native.json` via `app.config.ts`.
- **Runtime (hot-reloadable JS, no rebuild):** theme tokens, enabled modules, api
  base url, feature flags → `brands/<id>/flavor.config.ts` (`@brand`).

## Native customization (config plugins, NOT manual edits)

`android/` and `ios/` are **generated** by `expo prebuild` and gitignored. Treat
them as build output:

- ❌ Do **not** hand-edit `build.gradle`, `AndroidManifest.xml`, `Info.plist`,
  `Podfile`, etc. `prebuild --clean` regenerates from scratch and your edits are lost.
- ✅ Express native changes in `app.config.ts` (`plugins`, `android`, `ios`,
  permissions, intent filters) or a custom **config plugin** under `plugins/` that
  Expo re-applies on every prebuild.

**Don't use Gradle `productFlavors` for white-labeling.** This project's brand
model already gives per-brand `applicationId`, app name, icons and splash via
`APP_BRAND` → `app.config.ts` — one build per brand, parameterized, and it
survives every prebuild. If a specific native requirement genuinely forces Gradle
flavors, inject them with a config plugin (e.g. `plugins/withBrandFlavors.js` using
`withAppBuildGradle`) and add it to `app.config.ts` `plugins` — never by editing
the generated `build.gradle`.

## Firebase

Not integrated yet. `@core/firebase` exposes typed wrapper interfaces with no-op
stubs (`auth`, `firestore`, `messaging`, `analytics`, `crashlytics`,
`remoteConfig`). Modules call the wrappers; going live is a swap in
`src/core/firebase/index.ts`, not a refactor. See that file's header.

## Docs

- `COMMANDS.md` — **quick copy-paste command cheat sheet** (install / run / release). Start here.
- `GIT_WORKFLOW.md` — **how the team pushes/pulls** (branches, commits, what gets pushed).
- `ADDING_A_FEATURE.md` — **the playbook for building a feature** from a prototype +
  API doc (every developer follows this exactly).
- `LOCAL_BUILD.md` — **new-machine setup → run → signed release** (Android, full detail).
- `FIREBASE.md` — **Firebase setup & usage** (FCM · Crashlytics · Firestore): console
  steps for Android + iOS, where the config files go, and how modules use the seam.
- `CONVENTIONS.md` — the rules every module follows (read first).
- `MODULE_PROMPT.md` — paste-in prompt for generating a module outside Claude Code.
