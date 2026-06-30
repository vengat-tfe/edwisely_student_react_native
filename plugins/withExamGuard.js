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

function withExamGuard(config) {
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
