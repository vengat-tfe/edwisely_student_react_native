// Message-agnostic reading of an auth `data.state` — the ONE place the login and
// password-reset screens decide "is this a lock / a cooldown, and how long?". Branching
// on `state` (not the human `message`) is what keeps the lock UI working when the backend
// rewords the message or sends it as HTML. (The previous code keyed the lock on the exact
// string `message === 'Multiple incorrect attempts'`; once the server changed it to
// "Account temporarily blocked …" that check silently stopped matching and the whole
// lock/countdown feature went dead — this module exists so that can't recur.)
import { secondsUntilIST } from '@core/utils';

import type { AuthData } from './types';

/** Hard lock (Sign-in disabled + countdown): `data.state` is 'blocked' or 'locked'. */
export const isLockState = (state?: string): boolean => state === 'blocked' || state === 'locked';

/** Short OTP cooldown (resend disabled + countdown): `data.state` is 'rate_limited'. Also
 *  treats a bare `retry_after` with NO state as a cooldown (legacy / defensive). */
export const isRateLimitState = (data?: AuthData): boolean =>
  data?.state === 'rate_limited' || (!data?.state && typeof data?.retry_after === 'number');

/** Seconds to wait for a lock/cooldown. The backend sends `retry_after` on BOTH; fall back
 *  to the absolute `blocked_time` (IST) for a lock that omits it. */
export const waitSeconds = (data?: AuthData): number =>
  typeof data?.retry_after === 'number'
    ? data.retry_after
    : secondsUntilIST(data?.blocked_time ?? '');
