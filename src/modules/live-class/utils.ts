// Time + status helpers for Live Class. The backend sends IST "YYYY-MM-DD HH:MM:SS" with no zone
// (handoff §3) — always parse it as +05:30 so a device in another zone still gets the right instant.
import type { LiveClass, LiveClassStatus } from './types';

/** IST wall-clock string → epoch ms (null when missing/unparseable). */
export const parseIst = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, se] = m;
  const utc = Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, +(se ?? 0));
  return utc - 330 * 60_000; // IST is UTC+05:30
};

// ── Server clock (QA #29) ─────────────────────────────────────────────────────
// Every Live Class time (check-in `closes_at`, start / end) is a SERVER instant, but the countdowns
// ran on the phone's own clock — a phone ~10 s behind showed a 2-minute check-in as "2:10". The
// list/detail fetches measure the phone→server offset from the response `Date` header (see
// liveClassApi), and all Live Class time maths uses `serverNow()` instead of `Date.now()`.
let serverOffsetMs = 0;
// Ignore a measurement from a slow round trip (the midpoint estimate gets too loose) or an absurd
// offset (a broken/missing header) — keep the last good one instead.
const MAX_CLOCK_RTT_MS = 3_000;
const MAX_CLOCK_OFFSET_MS = 6 * 60 * 60_000;

/** "Now" on the server's clock (falls back to the phone clock until a fetch has measured it). */
export const serverNow = (): number => Date.now() + serverOffsetMs;

/** Record the server time from an HTTP `Date` header for a request sent at `t0`, answered at `t1`.
 *  NTP-style midpoint; the header has 1 s precision, so +500 ms centres the truncation. */
export const recordServerDate = (dateHeader: unknown, t0: number, t1: number): void => {
  if (typeof dateHeader !== 'string' || t1 - t0 > MAX_CLOCK_RTT_MS) return;
  const serverMs = Date.parse(dateHeader);
  if (!Number.isFinite(serverMs)) return;
  const offset = Math.round(serverMs + 500 - (t0 + t1) / 2);
  if (Math.abs(offset) <= MAX_CLOCK_OFFSET_MS) serverOffsetMs = offset;
};

/** The 15-minute pre-start join window (§6.1 / §6.3). */
export const JOIN_WINDOW_MS = 15 * 60_000;

const truthy = (v: boolean | number | null | undefined): boolean => v === true || v === 1;

/** `display_status` is only correct at response time — recompute it against `now` so a card flips
 *  to Live / Ended between refetches. Cancelled + draft are terminal server states. */
export const effectiveStatus = (c: LiveClass, now: number): LiveClassStatus => {
  const server = c.display_status as LiveClassStatus;
  if (server === 'cancelled' || server === 'draft') return server;
  const start = parseIst(c.start_time);
  const end = parseIst(c.end_time);
  if (end != null && now > end) return 'past';
  if (start != null && now >= start) return 'live';
  if (start != null) return 'upcoming';
  return server === 'live' || server === 'past' ? server : 'upcoming';
};

/** Join enabled: server says so, OR the join window has opened since the last fetch. Never for a
 *  cancelled/ended class. The tap still goes through `joinLiveClass`, which is the real gate. */
export const canJoinNow = (c: LiveClass, now: number): boolean => {
  const status = effectiveStatus(c, now);
  if (status !== 'upcoming' && status !== 'live') return false;
  if (truthy(c.can_join)) return true;
  const start = parseIst(c.start_time);
  return start != null && now >= start - JOIN_WINDOW_MS;
};

export const hasRecording = (c: LiveClass): boolean => truthy(c.has_recording);

/** An open check-in this student hasn't answered yet, still inside its window. Only for a class
 *  that is live right now (web parity — the banner is never shown for an upcoming/ended class). */
export const pendingCheckin = (
  c: LiveClass,
  now: number,
): { id: number; closesAt: number } | null => {
  const ck = c.active_checkin;
  if (effectiveStatus(c, now) !== 'live' || !ck || ck.responded) return null;
  const closesAt = parseIst(ck.closes_at);
  if (closesAt == null || closesAt <= now) return null;
  return { id: ck.id, closesAt };
};

/** Refresh cadence (§6.1, same rule as the web): every 20 s while a class is live OR one of the
 *  boundaries (start − 15 min, start, end) of an upcoming/live class falls in [now − 1 min,
 *  now + 15 min]; otherwise no polling (the screens' clock tick re-evaluates this as time passes). */
export const FAST_REFRESH_MS = 20_000;
/** Background reload of the Upcoming list when nothing is near a boundary (QA #47). */
export const SLOW_REFRESH_MS = 60_000;
const LOOKAHEAD_MS = 15 * 60_000;
const LOOKBACK_MS = 60_000;
export const needsFastRefresh = (rows: LiveClass[] | undefined, now: number): boolean =>
  (rows ?? []).some((c) => {
    const status = c.display_status;
    if (status !== 'upcoming' && status !== 'live') return false;
    if (status === 'live' || truthy(c.checkin_open)) return true;
    const start = parseIst(c.start_time);
    const end = parseIst(c.end_time);
    return [start != null ? start - JOIN_WINDOW_MS : null, start, end].some(
      (b) => b != null && b >= now - LOOKBACK_MS && b <= now + LOOKAHEAD_MS,
    );
  });

// Dates/times are shown in IST (Asia/Kolkata) on every device, like the web. Formatted by hand from
// the UTC fields of an IST-shifted instant — deterministic on both Hermes/iOS and Hermes/Android
// without depending on Intl time-zone support.
const IST_OFFSET_MS = 330 * 60_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const istParts = (ms: number): Date => new Date(ms + IST_OFFSET_MS);

/** "Thu, 15 Oct" (IST). Empty when the class has no time yet. */
export const fmtDate = (s: string | null | undefined): string => {
  const ms = parseIst(s);
  if (ms == null) return '';
  const d = istParts(ms);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

const fmtClock = (ms: number): string => {
  const d = istParts(ms);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
};

/** "10:00 am – 11:00 am" (IST), or just the start time, or '' when unset. */
export const fmtTimeRange = (
  startS: string | null | undefined,
  endS: string | null | undefined,
) => {
  const start = parseIst(startS);
  const end = parseIst(endS);
  if (start == null) return '';
  return end != null ? `${fmtClock(start)} – ${fmtClock(end)}` : fmtClock(start);
};

/** m:ss countdown (clamped at 0). */
export const fmtCountdown = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const fileNameOf = (url: string): string => {
  const raw = (url.split('?')[0] ?? '').split('/').pop() || 'file';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};
export const extOf = (url: string): string =>
  (fileNameOf(url).split('.').pop() ?? '').toLowerCase();
