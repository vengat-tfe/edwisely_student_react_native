// Default Expo Metro config. Kept explicit so brand/asset resolution can be tuned later.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Ensure react and react-native always resolve from the root node_modules.
// Required by react-native-exam-guard to prevent a dual-React instance error.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  react: path.resolve(__dirname, 'node_modules/react'),
  'react-native': path.resolve(__dirname, 'node_modules/react-native'),
};

module.exports = config;
