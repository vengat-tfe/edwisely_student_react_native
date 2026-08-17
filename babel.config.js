/**
 * Babel config — module-resolver aliases MUST mirror tsconfig.json "paths".
 * Plugin ORDER matters: react-native-worklets-core/plugin (VisionCamera frame
 * processors, used by @core/faceproctor) must come BEFORE, and the
 * Reanimated/keyboard-controller plugin must be LAST.
 */
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
          alias: {
            '@app': './src/app',
            '@core': './src/core',
            '@modules': './src/modules',
            '@store': './src/store',
            '@brand': './current-brand',
          },
        },
      ],
      // VisionCamera frame processors (@core/faceproctor face detection) run on the
      // worklets-core runtime — its babel plugin must precede reanimated's.
      'react-native-worklets-core/plugin',
      'react-native-reanimated/plugin',
    ],
  };
};
