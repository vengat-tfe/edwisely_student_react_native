// ─────────────────────────────────────────────────────────────────────────────
// withExamGuard.js — Expo config plugin for react-native-exam-guard
//
// SCOPE: iOS only.
//
// Android needs NOTHING here: the permissions + Device-Admin <receiver> are
// declared in the library module's own AndroidManifest.xml, and the
// device_admin.xml resource ships in its res/ — all of which the Android
// manifest/resource merger pulls into the app automatically at build time.
//
// iOS is the exception: CocoaPods can ship the library's frameworks (see the
// podspec) but there is NO way to merge Info.plist usage-description keys from a
// pod into the app's Info.plist. So those keys must be injected here (or added
// to the app's Info.plist by hand). This plugin does exactly that on prebuild.
//
// Options (all optional), passed via app.json:
//   ["react-native-exam-guard", { "bluetoothMessage": "...", "faceIDMessage": "..." }]
// ─────────────────────────────────────────────────────────────────────────────

const { withInfoPlist, createRunOncePlugin } = require('@expo/config-plugins');

const pkg = require('../package.json');

const DEFAULT_BLUETOOTH_MSG =
  'Used during exams to detect nearby Bluetooth devices that could be used to cheat.';
const DEFAULT_FACEID_MSG =
  'Used to confirm your device has a secure lock screen before starting an exam.';

// ── iOS: Info.plist usage descriptions ──────────────────────────────────────
function withExamGuardInfoPlist(config, props) {
  return withInfoPlist(config, (config) => {
    const plist = config.modResults;
    if (!plist.NSBluetoothAlwaysUsageDescription) {
      plist.NSBluetoothAlwaysUsageDescription =
        (props && props.bluetoothMessage) || DEFAULT_BLUETOOTH_MSG;
    }
    if (!plist.NSFaceIDUsageDescription) {
      plist.NSFaceIDUsageDescription =
        (props && props.faceIDMessage) || DEFAULT_FACEID_MSG;
    }
    return config;
  });
}

const withExamGuard = (config, props = {}) => {
  // Android is handled entirely by the library's AndroidManifest.xml (merged).
  config = withExamGuardInfoPlist(config, props);
  return config;
};

module.exports = createRunOncePlugin(withExamGuard, pkg.name, pkg.version);
