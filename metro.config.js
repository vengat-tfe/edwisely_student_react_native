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

module.exports = config;
