/**
 * Architecture is enforced here, not by goodwill.
 *
 * Layers (eslint-plugin-boundaries):
 *   app     -> may import: app, core, modules, store, brand
 *   store   -> may import: store, core, modules
 *   modules -> may import: core, store, brand, and OTHER modules ONLY via their barrel
 *   core    -> may import: core only (read-mostly, owner-reviewed)
 *   brand   -> may import: core only (flavor config / tokens)
 *
 * Bans (no-restricted-imports): modules must never touch raw networking/storage.
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2021, sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: {
    react: { version: 'detect' },
    // Resolve @core/@modules/@app/@store/@brand so boundaries can classify imports.
    'import/resolver': { typescript: { alwaysTryTypes: true } },
    'boundaries/elements': [
      { type: 'app', pattern: 'src/app/*' },
      { type: 'store', pattern: 'src/store/*' },
      { type: 'core', pattern: 'src/core/*' },
      { type: 'modules', pattern: 'src/modules/*', capture: ['module'] },
      { type: 'brand', pattern: 'brands/*' },
    ],
    'boundaries/include': ['src/**/*', 'brands/**/*'],
  },
  plugins: ['@typescript-eslint', 'react', 'react-hooks', 'import', 'boundaries', 'prettier'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
    'plugin:boundaries/recommended',
    'prettier',
  ],
  rules: {
    'prettier/prettier': 'error',
    'react/react-in-jsx-scope': 'off',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],

    // RULE 1 + 2: which layer may import which. Cross-module imports allowed
    // only via the public barrel (enforced by 'boundaries/no-private' below).
    'boundaries/element-types': [
      'error',
      {
        default: 'disallow',
        rules: [
          { from: 'app', allow: ['app', 'core', 'store', 'modules', 'brand'] },
          { from: 'store', allow: ['store', 'core', 'modules'] },
          { from: 'modules', allow: ['core', 'store', 'brand', 'modules'] },
          { from: 'core', allow: ['core'] },
          { from: 'brand', allow: ['core', 'brand'] },
        ],
      },
    ],
    // RULE 2: a module may only reach another module through its index barrel.
    'boundaries/no-private': ['error', { allowUncles: false }],
    'boundaries/no-unknown': 'off',
    'boundaries/no-unknown-files': 'off',
  },
  overrides: [
    {
      // RULE 3: inside modules, ban raw networking/storage/SDKs. Use core only.
      files: ['src/modules/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'axios',
                message: 'Use @core/api (request helper / client), never raw axios.',
              },
              { name: 'react-native-mmkv', message: 'Use @core/storage, never raw MMKV.' },
              {
                name: 'expo-secure-store',
                message: 'Use @core/storage secure wrapper, never raw secure-store.',
              },
              {
                name: '@react-native-async-storage/async-storage',
                message: 'AsyncStorage is banned. Use @core/storage.',
              },
              { name: 'i18next', message: 'Use @core/i18n, never i18next directly.' },
              {
                name: 'centrifuge',
                message: 'Call @core/realtime (useRealtimeSubscription), never the Centrifugo SDK.',
              },
              {
                name: '@datadog/mobile-react-native',
                message: 'Call @core/datadog wrappers, never the Datadog SDK directly.',
              },
              {
                name: '@datadog/mobile-react-native-session-replay',
                message: 'Session Replay is wired in @core/datadog; never import the SDK directly.',
              },
              {
                name: 'socket.io-client',
                message:
                  'Socket.IO is retired — the /app-socket stack was deleted. Use @core/realtime.',
              },
            ],
            patterns: [
              {
                group: ['@react-native-firebase/*'],
                message: 'Call @core/firebase wrappers, never the Firebase SDK directly.',
              },
              {
                group: ['@datadog/mobile-react-native/*'],
                message: 'Call @core/datadog wrappers, never the Datadog SDK directly.',
              },
              {
                // Reaching OUT of the module via relative paths (../../core, ../../store...).
                // Intra-module relatives (./, ../sibling) are fine. Cross-layer = use aliases.
                group: ['../../**'],
                message: 'No cross-layer relative imports. Use @core/@modules/@store/@app/@brand.',
              },
            ],
          },
        ],
      },
    },
    {
      // Tooling/config files run in Node and are exempt from layer rules.
      files: ['*.js', '*.config.ts', 'scripts/**', 'plopfile.js', 'jest.setup.ts'],
      env: { node: true },
      rules: {
        'boundaries/element-types': 'off',
        '@typescript-eslint/no-var-requires': 'off',
        // app.config.ts requires the brand's native.ts dynamically by APP_BRAND.
        '@typescript-eslint/no-require-imports': 'off',
      },
    },
  ],
};
