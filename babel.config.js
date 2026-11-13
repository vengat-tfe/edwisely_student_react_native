/**
 * Babel config — module-resolver aliases MUST mirror tsconfig.json "paths".
 * Plugin ORDER matters: react-native-worklets-core/plugin (VisionCamera frame processors,
 * @core/faceproctor) must come BEFORE, and the Reanimated plugin must be LAST.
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
      'react-native-worklets-core/plugin',
      'react-native-reanimated/plugin',
    ],
  };
};
