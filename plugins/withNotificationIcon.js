const {
  withAndroidManifest,
  withAndroidColors,
  withDangerousMod,
  AndroidConfig,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Sets the Android FCM small-notification icon + tint color, surviving every
 * `expo prebuild` (android/ is regenerated each time, so a hand-edited manifest / res
 * file is wiped — this re-applies them).
 *
 * WHY: Android 8.0+ requires a dedicated small notification icon — a WHITE SILHOUETTE on
 * a TRANSPARENT background. Without it, a backgrounded FCM "notification" message shows a
 * plain white square in the status bar. iOS needs nothing here (it uses the app icon).
 *
 * WHAT IT DOES:
 *   1. Copies the brand icon PNG → android/app/src/main/res/drawable/notification_icon.png
 *   2. Adds a `notification_icon_color` color resource (the status-bar tint).
 *   3. Registers both as the Firebase Messaging defaults via <meta-data> in the manifest:
 *        com.google.firebase.messaging.default_notification_icon  → @drawable/notification_icon
 *        com.google.firebase.messaging.default_notification_color → @color/notification_icon_color
 *
 * Options (passed from app.config.ts):
 *   iconPath  project-relative path to the source PNG (e.g. './brands/edwisely/assets/notification-icon.png')
 *   color     hex tint (e.g. '#7E4A8E'); defaults to white.
 *
 * SAFE WHEN ABSENT: if the source PNG doesn't exist at prebuild it warns and skips the
 * copy (prebuild still succeeds) — Firebase then falls back to the app icon.
 */

const DRAWABLE_NAME = 'notification_icon';
const COLOR_NAME = 'notification_icon_color';
const ICON_META = 'com.google.firebase.messaging.default_notification_icon';
const COLOR_META = 'com.google.firebase.messaging.default_notification_color';

function copyIcon(config, iconPath) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const src = path.resolve(cfg.modRequest.projectRoot, iconPath);
      if (!fs.existsSync(src)) {
        // eslint-disable-next-line no-console
        console.warn(
          `[withNotificationIcon] source icon not found at ${src} — skipping. ` +
            `Place a white, transparent-background PNG there for a correct Android notification icon.`,
        );
        return cfg;
      }
      const destDir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(src, path.join(destDir, `${DRAWABLE_NAME}.png`));
      return cfg;
    },
  ]);
}

function addColor(config, color) {
  return withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: COLOR_NAME,
      value: color,
    });
    return cfg;
  });
}

function addManifestMeta(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    // The `tools:` namespace must be declared on <manifest> for tools:replace to work.
    if (!manifest.manifest.$) manifest.manifest.$ = {};
    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    // @react-native-firebase/messaging ships its OWN default_notification_icon/color
    // meta-data, so a plain add conflicts at manifest-merge time. tools:replace makes
    // OUR value win instead of failing the merge.
    const setMeta = (name, resource) => {
      AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, name, resource, 'resource');
      const item = (app['meta-data'] ?? []).find((e) => e.$['android:name'] === name);
      if (item) item.$['tools:replace'] = 'android:resource';
    };
    setMeta(ICON_META, `@drawable/${DRAWABLE_NAME}`);
    setMeta(COLOR_META, `@color/${COLOR_NAME}`);
    return cfg;
  });
}

module.exports = function withNotificationIcon(config, { iconPath, color = '#FFFFFF' } = {}) {
  if (!iconPath) return config;
  config = copyIcon(config, iconPath);
  config = addColor(config, color);
  config = addManifestMeta(config);
  return config;
};
