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
