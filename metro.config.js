// Default Expo Metro config. Kept explicit so brand/asset resolution can be tuned later.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// current-brand/ is gitignored (it's a generated copy of the active brand),
// so Watchman skips it by default. Explicitly add it so Metro can resolve
// @brand/assets/* imports (icons, splash, etc.).
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, 'current-brand'),
];

// Ensure react and react-native always resolve from the root node_modules.
// Required by react-native-exam-guard to prevent a dual-React instance error.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  react: path.resolve(__dirname, 'node_modules/react'),
  'react-native': path.resolve(__dirname, 'node_modules/react-native'),
};

// The Froala editor engine ships INSIDE the app bundle as `.txt` assets (offline,
// no CDN) behind @core/components RichTextEditor. Register `.txt` as an asset
// extension so `require('./assets/*.txt')` resolves to a bundled asset.
config.resolver.assetExts.push('txt');

// SDK 53 / RN 0.79 enable Metro "package.json exports" resolution by default, which breaks deep
// subpath imports whose package `exports` map doesn't list them — e.g. @react-native-firebase
// requiring `promise/setimmediate/rejection-tracking` (the file exists on disk; only the exports
// map hides it). Revert to classic node_modules resolution to match how this app was built.
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
