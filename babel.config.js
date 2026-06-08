/**
 * Babel config — module-resolver aliases MUST mirror tsconfig.json "paths".
 * Reanimated/keyboard-controller plugin must be last.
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
      'react-native-reanimated/plugin',
    ],
  };
};
