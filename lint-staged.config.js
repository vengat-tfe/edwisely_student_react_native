// Vendored third-party libraries live under library/ (e.g. library/react-native-exam-guard).
// They follow their own lint rules, not the app's, and are excluded from eslint (.eslintignore)
// + typecheck (tsconfig) — so never run the app's lint/format over them in the pre-commit hook.
const EXCLUDED = ['/library/'];

const keep = (files) =>
  files.filter((f) => !EXCLUDED.some((e) => f.replace(/\\/g, '/').includes(e)));
const quote = (files) => files.map((f) => `"${f}"`).join(' ');

module.exports = {
  '*.{ts,tsx}': (files) => {
    const f = keep(files);
    if (!f.length) return [];
    return [
      `eslint --fix --max-warnings 0 ${quote(f)}`,
      `prettier --write ${quote(f)}`,
    ];
  },
  '*.{json,md}': (files) => {
    const f = keep(files);
    if (!f.length) return [];
    return [`prettier --write ${quote(f)}`];
  },
};
