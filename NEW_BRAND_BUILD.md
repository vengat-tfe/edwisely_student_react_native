# App Build Guide — New Brand (Android Studio & Xcode)

A single, self-contained runbook for a developer to **generate a build for a brand**
end-to-end: create the brand → set the brand + environment → generate the release
build in **Android Studio** (Android) and **Xcode** (iOS).

Follow it top to bottom. You don't need any other doc.

---

## 🔑 Read this first — how brand + environment work

This is a **white-label** app. The **brand** (name, icon, bundle id, theme) and the
**environment** (`staging` / `production` — which backend it talks to) are **chosen at
`expo prebuild` time and BAKED into the generated `android/` and `ios/` projects.**

> **Android Studio and Xcode only COMPILE what prebuild generated.**
> They do **not** know about the brand or the environment.

So the golden rule is always:

```
set brand + environment  →  expo prebuild --clean  →  THEN open Android Studio / Xcode
```

If you skip prebuild (or forget to set the environment), you'll ship the **wrong brand
or wrong backend**. There is no brand/env switch inside the IDE.

Two inputs control everything:

| Input       | Values                    | What it controls                                    |
| ----------- | ------------------------- | --------------------------------------------------- |
| `APP_BRAND` | a folder in `brands/`     | app name, icons, bundle id/package, theme, API keys |
| `APP_ENV`   | `staging` \| `production` | which backend base URL + constants the app uses     |

---

## 0. One-time machine setup

Install once per computer:

| Tool                    | Version    | Check           |
| ----------------------- | ---------- | --------------- |
| Node.js                 | 20 LTS     | `node -v`       |
| JDK                     | **17**     | `java -version` |
| Android Studio + SDK    | **API 35** | SDK Manager     |
| Xcode + CocoaPods (Mac) | latest     | iOS builds only |

Windows env vars (System settings → then reopen terminal):

```
ANDROID_HOME = C:\Users\<you>\AppData\Local\Android\Sdk
Path += %ANDROID_HOME%\platform-tools
```

Install JS deps once in the repo:

```powershell
npm install
```

---

## 1. Create the brand (skip if the brand folder already exists)

Each brand lives in `brands/<brandId>/`. Create it from the template:

```powershell
# copy the template folder
Copy-Item -Recurse brands\default brands\<brandId>
```

Then fill in the brand folder:

1. **`brands/<brandId>/native.json`** — the **build-time / native** identity.
   ⚠️ `android.package` and `ios.bundleIdentifier` **MUST be unique** (different from
   every other brand — this is the app's store identity).

   ```jsonc
   {
     "appName": "<Display Name>",
     "slug": "<brand>-student",
     "scheme": "<brandscheme>",
     "version": "1.0.0",
     "ios": { "bundleIdentifier": "com.<brand>.student", "buildNumber": "1" },
     "android": { "package": "com.<brand>.student", "versionCode": 1 },
     "assets": {
       "icon": "./assets/icon.png",
       "splashImage": "./assets/splash.png",
       "splashBackgroundColor": "#FFFFFF",
       "adaptiveIconForeground": "./assets/adaptive-icon.png",
       "adaptiveIconBackgroundColor": "#FFFFFF",
       "notificationIcon": "./assets/notification-icon.png",
       "notificationColor": "#000000",
     },
     // Include this block ONLY if the brand uses Firebase (FCM / Firestore).
     "firebase": {
       "googleServicesJson": "./google-services.json",
       "googleServicesPlist": "./GoogleService-Info.plist",
     },
   }
   ```

2. **`brands/<brandId>/assets/`** — replace with real **1024×1024** PNGs:
   `icon.png`, `splash.png`, `adaptive-icon.png`, `notification-icon.png`
   (white silhouette on transparent). No real art yet? Generate placeholders:
   `node scripts/gen-placeholder-assets.js`.

3. **`brands/<brandId>/flavor.config.ts`** — the **runtime** brand config (theme
   tokens, any base-URL overrides, feature flags, `enabledModules`, Freshchat widget id).

4. **Firebase files (only if the brand uses Firebase)** — drop
   `google-services.json` and `GoogleService-Info.plist` into `brands/<brandId>/`.
   The **package / bundle id inside those files must match `native.json`**, or
   FCM/Firestore won't initialise. No Firebase for this brand? Remove the `"firebase"`
   block from `native.json` and don't add the files — the app builds fine without it.

> Full brand-authoring reference: `README.md` → "How to add a NEW BRAND FLAVOR".

---

## 2. Set the brand + environment, then prebuild

This is the step that **bakes** brand + environment into the native projects.

**Windows (PowerShell):**

```powershell
$env:APP_BRAND="<brandId>"
$env:APP_ENV="production"          # "production" for a live build · "staging" for QA
npm run brand:switch <brandId>      # materialize the brand → current-brand/
npx expo prebuild --clean           # regenerate android/ + ios/ with THIS brand + env
```

**macOS / Linux:**

```bash
APP_BRAND=<brandId> APP_ENV=production npm run brand:switch <brandId>
APP_BRAND=<brandId> APP_ENV=production npx expo prebuild --clean
```

> You can instead put `APP_BRAND=<brandId>` and `APP_ENV=production` in a `.env` file
> (copy `.env.example`). Inline (above) is the most explicit and is recommended when
> cutting a real build.

### ✅ Verify BEFORE you open the IDE

```powershell
npx expo config --type public
```

Confirm the output shows:

```
extra: { appBrand: '<brandId>', appEnv: 'production', ... }
name:  '<Display Name>'      // your brand's app name
```

If `appEnv` / `appBrand` are wrong here, **stop** — fix `APP_ENV`/`APP_BRAND` and
re-run `prebuild --clean`. Building now would ship the wrong config.

---

## 3. Android build — Android Studio

### 3a. Create an upload keystore (once per brand — back it up!)

Each brand has its own `applicationId`, so each needs its **own keystore**.

```powershell
mkdir keystores
keytool -genkeypair -v -storetype PKCS12 `
  -keystore keystores\<brandId>-upload.keystore `
  -alias <brandId>-upload -keyalg RSA -keysize 2048 -validity 10000
```

⚠️ **Losing this file = you can never update the app on the Play Store.** Store a
backup in a secure vault. `keystores/` is gitignored — never commit it.

### 3b. Generate the signed build

1. Open **Android Studio → File → Open →** select the generated **`android/`** folder.
2. Wait for **Gradle sync** to finish.
3. **Build → Generate Signed Bundle / APK…**
   - Choose **Android App Bundle (.aab)** for the Play Store, or **APK** for
     sideload / internal testing.
   - **Key store path:** select `keystores/<brandId>-upload.keystore`; enter the
     store password, key alias (`<brandId>-upload`), and key password.
   - Build variant: **release** → **Finish**.

Android Studio's wizard handles signing through this dialog — you do **not** need any
Gradle `-P` credential flags for this path.

**Outputs:**

- AAB → `android/app/build/outputs/bundle/release/app-release.aab`
- APK → `android/app/build/outputs/apk/release/app-release.apk`

> Prefer the command line? `cd android && .\gradlew bundleRelease` also works — but then
> the signing credentials must be provided as Gradle properties (see `LOCAL_BUILD.md` §3).

---

## 4. iOS build — Xcode (Mac only)

1. Open **`ios/<slug>.xcworkspace`** — the **`.xcworkspace`**, NOT the `.xcodeproj`.
2. Select the app target → **Signing & Capabilities** → pick your **Team**
   (Apple Developer account); let Xcode manage signing, or select your provisioning
   profile.
3. Choose a real device / **Any iOS Device (arm64)** as the run destination
   (not a simulator).
4. **Product → Archive** — Archive uses the **Release** configuration by default.
5. In the **Organizer** window that opens → **Distribute App** → **App Store Connect**
   (or Ad Hoc / Enterprise as needed) → follow the upload steps.

> The environment (`APP_ENV=production`) is already baked from step 2 — nothing to set
> in Xcode for that.

---

## 5. Building a DIFFERENT brand or environment later

Because brand + env are baked into `android/`/`ios/`, you must **re-bake** whenever you
switch either:

```powershell
$env:APP_BRAND="<otherBrand>"
$env:APP_ENV="staging"              # or production
npm run brand:switch <otherBrand>
npx expo prebuild --clean           # ALWAYS --clean when switching brand or env
```

Then repeat step 3 / 4. `--clean` is mandatory — it wipes the previous brand/env from
`android/`/`ios/` so nothing stale (name, icon, bundle id, backend) leaks in.

---

## 6. Troubleshooting

| Symptom                                 | Cause / Fix                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------- |
| App shows the **old brand** name/icon   | You skipped `--clean`. Run `npx expo prebuild --clean`.                     |
| App hits the **wrong backend**          | `APP_ENV` wasn't set before prebuild. Set it, `prebuild --clean`, rebuild.  |
| `npx expo config` shows wrong `appEnv`  | Env var not applied — set `APP_ENV` in the same shell, re-run prebuild.     |
| Unknown brand `"…"`                     | `brands/<brandId>/` folder is missing or misnamed.                          |
| FCM / Firestore not working             | `google-services.json`/`plist` package id ≠ `native.json` package/bundle.   |
| `Unsupported class file major version`  | Not on JDK 17. Switch JDK.                                                  |
| API 35 not installed                    | Android Studio → SDK Manager → Android 15 (API 35).                         |
| iOS: pods / build errors after prebuild | `cd ios && pod install` (usually automatic), reopen the **`.xcworkspace`**. |
| Metro / stale JS after switching        | `npx expo start -c`.                                                        |

---

## 7. Quick reference (cheat sheet)

```powershell
# 1. brand folder exists in brands/<brandId>/ (native.json + assets [+ firebase files])

# 2. bake brand + environment
$env:APP_BRAND="<brandId>"
$env:APP_ENV="production"
npm run brand:switch <brandId>
npx expo prebuild --clean
npx expo config --type public     # verify appBrand + appEnv

# 3. Android → Android Studio: open android/  →  Build ▸ Generate Signed Bundle/APK ▸ release
# 4. iOS     → Xcode: open ios/*.xcworkspace  →  Product ▸ Archive ▸ Distribute
```

**Hard rules**

- Never hand-edit `android/` or `ios/` — they're regenerated by prebuild. Brand/env
  changes live in `brands/<id>/` + `app.config.ts`.
- Always `--clean` when switching brand or environment.
- Each brand = its own keystore. Back it up; never commit it.
