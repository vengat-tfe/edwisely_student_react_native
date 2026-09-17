const { withAppBuildGradle, withInfoPlist } = require('@expo/config-plugins');

/**
 * Sets DIFFERENT marketing versions per platform. Expo's top-level `version` is a
 * single shared value (iOS CFBundleShortVersionString + Android versionName), so this
 * overrides each platform independently on every prebuild:
 *   iOS     -> Info.plist CFBundleShortVersionString
 *   Android -> app/build.gradle versionName
 * Missing/empty props are left untouched (falls back to the top-level `version`).
 * @param {{ ios?: string, android?: string }} props
 */
module.exports = function withPlatformVersions(config, props) {
  const iosVersion = props && props.ios;
  const androidVersion = props && props.android;
  if (iosVersion) {
    config = withInfoPlist(config, (cfg) => {
      cfg.modResults.CFBundleShortVersionString = iosVersion;
      return cfg;
    });
  }
  if (androidVersion) {
    config = withAppBuildGradle(config, (cfg) => {
      if (cfg.modResults.language !== 'groovy') return cfg;
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /versionName\s+["'][^"']*["']/,
        `versionName "${androidVersion}"`,
      );
      return cfg;
    });
  }
  return config;
};
