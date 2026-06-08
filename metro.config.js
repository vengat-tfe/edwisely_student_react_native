// Default Expo Metro config. Kept explicit so brand/asset resolution can be tuned later.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

module.exports = config;
