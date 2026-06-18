// Date helpers for the Attendance regularization form. (Attendance data is now
// API-driven — see services/attendanceApi.ts; only these pure helpers remain.)
export const REG_WINDOW = 15; // regularization allowed within the last N days
const WDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const toISO = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromISO = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};
export const fmtDateLabel = (d: Date): string =>
  `${WDAYS[d.getDay()]}, ${d.getDate()} ${MONS[d.getMonth()]}`;
