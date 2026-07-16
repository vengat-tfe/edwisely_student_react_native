const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withSettingsGradle,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// ─── Permissions ─────────────────────────────────────────────────────────────

const EXAM_GUARD_PERMISSIONS = [
  'android.permission.PACKAGE_USAGE_STATS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.READ_PHONE_STATE',
  'android.permission.EXPAND_STATUS_BAR',
];

function addPermissions(manifest) {
  if (!manifest['uses-permission']) {
    manifest['uses-permission'] = [];
  }

  const existing = new Set(
    manifest['uses-permission'].map((p) => p.$?.['android:name']),
  );

  for (const perm of EXAM_GUARD_PERMISSIONS) {
    if (!existing.has(perm)) {
      const entry = { $: { 'android:name': perm } };
      if (perm === 'android.permission.PACKAGE_USAGE_STATS') {
        entry.$['tools:ignore'] = 'ProtectedPermissions';
      }
      manifest['uses-permission'].push(entry);
    }
  }

  // Ensure the tools namespace is declared on <manifest>
  if (!manifest.$) manifest.$ = {};
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

  return manifest;
}

// ─── Device Admin receiver ───────────────────────────────────────────────────

const ADMIN_RECEIVER = {
  $: {
    'android:name': 'com.examguard.ExamGuardAdminReceiver',
    'android:permission': 'android.permission.BIND_DEVICE_ADMIN',
    'android:exported': 'true',
  },
  'meta-data': [
    {
      $: {
        'android:name': 'android.app.device_admin',
        'android:resource': '@xml/device_admin',
      },
    },
  ],
  'intent-filter': [
    {
      action: [
        { $: { 'android:name': 'android.app.action.DEVICE_ADMIN_ENABLED' } },
      ],
    },
  ],
};

function addDeviceAdminReceiver(application) {
  if (!application.receiver) {
    application.receiver = [];
  }

  const already = application.receiver.some(
    (r) => r.$?.['android:name'] === 'com.examguard.ExamGuardAdminReceiver',
  );

  if (!already) {
    application.receiver.push(ADMIN_RECEIVER);
  }

  return application;
}

// ─── Copy device_admin.xml ────────────────────────────────────────────────────

function withDeviceAdminXml(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const src = path.resolve(
        __dirname,
        '../node_modules/react-native-exam-guard/android/src/main/res/xml/device_admin.xml',
      );
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/res/xml',
      );
      const dest = path.join(destDir, 'device_admin.xml');

      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.mkdirSync(destDir, { recursive: true });
        fs.copyFileSync(src, dest);
      }

      return cfg;
    },
  ]);
}

// ─── Native module linking ────────────────────────────────────────────────────

function withExamGuardSettingsGradle(config) {
  return withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(':react-native-exam-guard')) {
      cfg.modResults.contents += `
include ':react-native-exam-guard'
project(':react-native-exam-guard').projectDir = new File(rootProject.projectDir, '../node_modules/react-native-exam-guard/android')
`;
    }
    return cfg;
  });
}

function withExamGuardAppBuildGradle(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes("project(':react-native-exam-guard')")) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    implementation project(':react-native-exam-guard')`,
      );
    }
    return cfg;
  });
}

function withExamGuardMainApplication(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const mainAppPath = require('path').join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java/com/edwisely/student/MainApplication.kt',
      );
      if (!require('fs').existsSync(mainAppPath)) return cfg;

      let contents = require('fs').readFileSync(mainAppPath, 'utf8');

      if (!contents.includes('ExamGuardPackage')) {
        contents = contents.replace(
          'import com.facebook.react.PackageList',
          'import com.examguard.ExamGuardPackage\nimport com.facebook.react.PackageList',
        );
        contents = contents.replace(
          'val packages = PackageList(this).packages',
          'val packages = PackageList(this).packages\n            packages.add(ExamGuardPackage())',
        );
        require('fs').writeFileSync(mainAppPath, contents, 'utf8');
      }

      return cfg;
    },
  ]);
}

// ─── Main plugin ─────────────────────────────────────────────────────────────

// The vendored `react-native-exam-guard` ships JS ONLY — its Android native module
// (Kotlin `ExamGuardPackage`/`ExamGuardNative` + `android/build.gradle` +
// `res/xml/device_admin.xml`) is not present in the package (nor in git history).
// Wiring a Gradle project that has no code fails the build with
// "No matching variant of project :react-native-exam-guard", and the device-admin
// receiver's `@xml/device_admin` reference would fail resource compilation. So when
// that native folder is absent we SKIP every Android wiring step — the JS-level
// guards still run (they already tolerate the missing native module, exactly as on
// iOS, which also ships no native impl here). This auto-re-enables the moment a real
// `android/` implementation is added to the package.
function examGuardAndroidPresent() {
  try {
    const pkgDir = path.dirname(require.resolve('react-native-exam-guard/package.json'));
    return fs.existsSync(path.join(pkgDir, 'android', 'build.gradle'));
  } catch {
    return false;
  }
}

function withExamGuard(config) {
  if (!examGuardAndroidPresent()) {
    // eslint-disable-next-line no-console
    console.warn(
      '[withExamGuard] react-native-exam-guard has no android/ native module — ' +
        'skipping Android native wiring so the build can proceed. ExamGuard native ' +
        'lockdown is unavailable on Android until that native code is added to the package.',
    );
    return config;
  }

  // 1. AndroidManifest permissions + receiver
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    addPermissions(manifest);
    addDeviceAdminReceiver(manifest.application[0]);
    return cfg;
  });

  // 2. Copy device_admin.xml into android/app/src/main/res/xml/
  config = withDeviceAdminXml(config);

  // 3. Wire native module: settings.gradle + app/build.gradle + MainApplication.kt
  config = withExamGuardSettingsGradle(config);
  config = withExamGuardAppBuildGradle(config);
  config = withExamGuardMainApplication(config);

  return config;
}

module.exports = withExamGuard;
