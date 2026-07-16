// Validation + constrained-input helpers (1:1 parity with the prototype's MVAL).
// Returns a human message or null (valid).

export const MONTHS_M = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/;
const URL_RE = /^([a-z][\w+.-]*:\/\/)?([\w-]+\.)+[\w-]{2,}(\/\S*)?$/i;

export const MVAL = {
  required: (v: unknown): string | null => (v && String(v).trim() ? null : 'Required'),
  email: (v: unknown): string | null =>
    !v || !String(v).trim()
      ? 'Required'
      : EMAIL_RE.test(String(v).trim())
        ? null
        : 'Enter a valid email',
  emailOpt: (v: unknown): string | null => (!v || !String(v).trim() ? null : MVAL.email(v)),
  phone: (v: unknown): string | null => {
    const d = String(v ?? '').replace(/\D/g, '');
    if (!d) return 'Required';
    const l = d.length > 10 ? d.slice(-10) : d;
    return PHONE_RE.test(l) ? null : 'Enter a valid 10-digit number';
  },
  phoneOpt: (v: unknown): string | null =>
    !v || !String(v).replace(/\D/g, '') ? null : MVAL.phone(v),
  url: (v: unknown): string | null =>
    !v || !String(v).trim() ? null : URL_RE.test(String(v).trim()) ? null : 'Enter a valid link',
  year: (v: unknown): string | null => {
    if (!v) return null;
    const n = +String(v).replace(/\D/g, '');
    const y = new Date().getFullYear();
    return n >= 1990 && n <= y + 6 ? null : `1990–${y + 6} only`;
  },
  // Grade/score: a number or percentage (8.79, 90, 90%, 100%) OR a letter grade — the letter,
  // an optional +/-, and an optional " Grade" suffix (A, A+, B-, "A Grade", "A+ Grade"). Never a
  // mix (100A, A12, 8.3f). Optional (empty is allowed).
  gradeOpt: (v: unknown): string | null => {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const numeric = /^\d{1,3}(\.\d{1,2})?%?$/.test(s);
    const letter = /^[A-Za-z][+-]?( Grade)?$/i.test(s);
    return numeric || letter ? null : 'Enter a valid grade (e.g. 8.79, 90%, A+, A+ Grade)';
  },
};

// Grade input sanitizer: strip characters that can never be part of a grade and cap the LENGTH
// (longest valid form is "A+ Grade" = 8; a space is allowed for that). It deliberately does NOT
// reshape the value on every keystroke — reshaping returned a shorter string than what was typed,
// which fought the native input (cursor jumps / "can't type more"). Format validity → `gradeOpt`.
export const GRADE_MAXLEN = 8;
export const mGrade = (v: unknown): string =>
  String(v ?? '')
    .replace(/[^a-zA-Z0-9 .%+-]/g, '')
    .slice(0, GRADE_MAXLEN);

// A month+year value ("Jan 2025" / "2025") → a sortable rank (year*12 + monthIndex), or
// null when there's no year yet or the value is 'Present'/empty.
export const monthYearRank = (v?: string): number | null => {
  const s = String(v ?? '').trim();
  if (!s || s === 'Present') return null;
  let mo = -1;
  let yr = -1;
  for (const p of s.split(/\s+/)) {
    const mi = MONTHS_M.indexOf(p);
    if (mi >= 0) mo = mi;
    else if (/^\d{4}$/.test(p)) yr = Number(p);
  }
  if (yr < 0) return null;
  return yr * 12 + (mo >= 0 ? mo : 0);
};
// End date must not precede the start date. Returns an error message or null.
// Empty sides and an ongoing 'Present' end are always allowed.
export const dateRangeError = (from?: string, to?: string): string | null => {
  const f = monthYearRank(from);
  const t = monthYearRank(to);
  return f != null && t != null && t < f ? 'End date can’t be before the start date' : null;
};
// A completion date (e.g. a certification) must not be in the future.
export const futureDateError = (v?: string): string | null => {
  const r = monthYearRank(v);
  if (r == null) return null;
  const now = new Date();
  return r > now.getFullYear() * 12 + now.getMonth() ? 'Date can’t be in the future' : null;
};

export const mDigits10 = (v: unknown): string => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
};
export const mFmtPhone = (v: unknown): string => {
  const d = mDigits10(v);
  if (d.length !== 10) return String(v ?? '');
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
};
export const mMaskPhone = (v: unknown): string => {
  const d = mDigits10(v);
  if (d.length !== 10) return String(v ?? '');
  return `+91 ••••• ${d.slice(6)}`;
};
export const mMaskEmail = (v: unknown): string => {
  const str = String(v ?? '');
  const at = str.indexOf('@');
  if (at < 2) return str;
  return str.slice(0, 2) + '•••' + str.slice(at);
};
