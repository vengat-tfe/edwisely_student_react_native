# Commands Cheat Sheet

Copy-paste these exactly. Commands are for **Windows (PowerShell)**.
Need full details/setup? See `LOCAL_BUILD.md`.

> The default brand is **edwisely** — so you don't set anything for it. Only pass a
> brand when building a _different_ one (see the bottom).

---

## 1. First time on this computer (run once, in order)

```powershell
npm install
```

⤷ Downloads all the project's libraries. Run once after cloning, and again **only**
when `package.json` changes.

```powershell
npm run brand:switch edwisely
```

⤷ Picks which app/brand you're building. Required once after cloning.

> You also need Android Studio + SDK + JDK 17 installed first — see `LOCAL_BUILD.md` §0.

---

## 2. Run the app on Android (development)

**First run (or after changing native config / adding a library):**

```powershell
npm run android
```

⤷ Builds the app, installs it on your emulator/phone, and starts it. Slow the first
time, fast after. (Make sure an emulator is running or a phone is connected.)

**Every day after that (you only changed JS/screens):**

```powershell
npm start
```

⤷ Starts the bundler. Open the already-installed app and reload — no rebuild needed.

---

## 3. Make an Android RELEASE file (for the Play Store / sharing)

> One-time setup needed first: a signing keystore + credentials — see `LOCAL_BUILD.md` §3.

```powershell
npm run prebuild:clean
cd android
.\gradlew bundleRelease
cd ..
```

⤷ Produces a signed **AAB** (Play Store upload) at:
`android\app\build\outputs\bundle\release\app-release.aab`

Want a standalone **APK** instead (to share/sideload)?

```powershell
cd android
.\gradlew assembleRelease
cd ..
```

⤷ Output: `android\app\build\outputs\apk\release\app-release.apk`

or ready to run commands are below

Run from the project root — no `cd` needed:

```powershell
npm run buildrelease:apk          # standalone APK (share / sideload)
npm run buildrelease:apk:clean    # same, but cleans first (use if a build acts up)
npm run buildrelease:aab          # App Bundle (.aab) for Play Store upload
```

⤷ Outputs:

- APK → `android\app\build\outputs\apk\release\app-release.apk`
- AAB → `android\app\build\outputs\bundle\release\app-release.aab`

**Signing:** with no keystore configured, release builds are **debug-signed** —
installable on any device for testing/sharing, but **NOT** uploadable to the Play
Store. For a real Play Store release, set up the upload keystore + the four
`EDWISELY_UPLOAD_*` Gradle properties (see `LOCAL_BUILD.md` §3); the **same**
commands above then sign with your upload key automatically.

> These npm scripts are **Windows-only** (`.\gradlew`). On macOS/Linux run
> `cd android && ./gradlew assembleRelease` (or `bundleRelease`) instead.

---

## 4. Run / release on iOS (Mac only — needs Xcode)

**Run (development):**

```bash
npm run ios
```

⤷ Builds and runs on the iOS simulator.

**Release:** open the project in Xcode and Archive it:

```bash
open ios/*.xcworkspace
```

⤷ In Xcode: **Product → Archive → Distribute App**. (Needs a Mac + Apple Developer
account. iOS release can't be done from Windows.)

---

## 5. Check your work before pushing (always run these 3)

```powershell
npm run typecheck     # types are correct
npm run lint          # code follows the rules
npm test              # tests pass
```

⤷ All three must pass before you commit/push.

---

## 6. Handy extras

```powershell
npm run module attendance        # create a NEW feature (see ADDING_A_FEATURE.md)
npm run brand:switch acme        # switch to a different brand
npx expo start -c                # clear cache if the app behaves weirdly
```

**Build a DIFFERENT brand (not edwisely):**

```powershell
npm run brand:switch acme
$env:APP_BRAND="acme"; npm run android        # run it
# release:
$env:APP_BRAND="acme"; npm run prebuild:clean; cd android; .\gradlew bundleRelease; cd ..
or
$env:APP_BRAND="acme"; npm run prebuild:clean; npm run buildrelease:aab
```

⤷ Always switch the brand AND pass `APP_BRAND` for non-default brands, so the right
app name/icon/bundle id is used.

---

## When do I need to rebuild (prebuild) vs just reload?

| You changed…                                                         | Do this                                      |
| -------------------------------------------------------------------- | -------------------------------------------- |
| A screen / JS / TS file                                              | just `npm start` and reload — **no rebuild** |
| `app.config.ts`, a brand `native.json`, a plugin, or added a library | `npm run android` (it rebuilds)              |
| Switched to a different brand                                        | `npm run brand:switch <brand>` then rebuild  |

> ⚠️ Never edit the `android/` or `ios/` folders by hand — they're regenerated. See `CONVENTIONS.md`.

## 7. Generate a build with a flavor (brand + environment)

Pick the **brand** (e.g. `alliance`, `edwisely`) and **environment** (`staging` | `production`)
in **one command**, then build. `npm run flavor` sets both — it copies the brand into
`current-brand/` **and** writes `APP_BRAND` / `APP_ENV` into `.env`, which Metro, prebuild,
**and Xcode/Android Studio all read** — so no `set` / `export` / `$env:` prefixes needed.
So it also works from an Xcode Archive or an Android Studio signed build.

```bash
# 1. select flavor (it writes APP_BRAND + APP_ENV into .env, copies the brand)
npm run flavor <brand> <staging|production>
# npm run flavor alliance production e.g. edwisely staging, alliance staging, …

npm run flavor:show    # confirm what's active → brand=alliance env=production


# 2. regenerate the native projects for that flavor
npx expo prebuild --clean

# 3. build
#    • quick dev run:       npm run ios     (or)  npm run android
#    • iOS release:         open ios/<AppName>.xcworkspace   → Xcode → Product ▸ Archive
#    • Android release:     open the android/ folder in Android Studio → Build ▸ Generate Signed Bundle/APK
#                           (or: cd android && ./gradlew assembleRelease)
```

- **Fresh clone:** `.env` doesn't exist yet → run step 1 **before your first build**
  (otherwise it defaults to `edwisely` / `staging`).
- You do **not** pass `APP_BRAND` / `APP_ENV` at build time — the `.env` from step 1 carries
  them, so Xcode Archive / Android Studio builds get the right brand + environment.
- Switch anytime by re-running step 1, e.g. `npm run flavor edwisely staging`.
