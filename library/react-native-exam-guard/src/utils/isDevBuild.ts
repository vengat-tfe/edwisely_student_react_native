// ─────────────────────────────────────────────────────────────────────────────
// isDevBuild.ts — True only in React Native debug builds (Metro/`__DEV__`),
// automatically false in release builds. Used to skip developer-tooling
// checks (USB debugging, ADB, developer options) while the dev team is
// actively building/testing, without needing to manually toggle anything —
// release builds shipped to students always enforce these checks.
// ─────────────────────────────────────────────────────────────────────────────

declare const __DEV__: boolean | undefined;

export const isDevBuild: boolean =
  typeof __DEV__ !== 'undefined' && __DEV__ === true;
