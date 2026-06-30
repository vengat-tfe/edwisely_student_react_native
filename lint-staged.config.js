const EXCLUDED = 'Safe Exam App';

const keep = (files) => files.filter((f) => !f.includes(EXCLUDED));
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
