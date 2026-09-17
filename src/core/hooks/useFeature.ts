// Runtime feature gating. A feature is ON = the last API value (mirrored to storage) when known,
// else the brand default. The API value is authoritative and reactive; the brand flag
// (flavor.featureFlags) is only the fallback before/without the API.
//
// Resolution (per the agreed contract):
//   stored mirror value  (true/false — the last API value; survives GC / other screens / cold start)
//   ?? brand default     (only when the API has NEVER answered on this device — e.g. right after a
//                         fresh login, until the owning query writes the mirror)
//
// The mirror is written by the query that OWNS the flag (see mirrorFeature — attendance is written
// from the dashboard stats query) and CLEARED on logout (clearFeatureFlags) so it can't leak into
// the next session.
import { env } from '@core/config/env';
import { storage, useStoredBoolean } from '@core/storage';

/** Runtime-gated features. Add a key here + its storage key + brand default to grow the set. */
export type FeatureKey = 'attendance' | 'courseRegistration';

const STORAGE_KEY: Record<FeatureKey, string> = {
  attendance: 'feature:attendance',
  courseRegistration: 'feature:courseRegistration',
};

const brandDefault = (key: FeatureKey): boolean => {
  switch (key) {
    case 'attendance':
      return env.flavor.featureFlags.needAttendance;
    case 'courseRegistration':
      return env.flavor.featureFlags.needCourseRegistration;
    default:
      return false;
  }
};

/** Resolved on/off for a runtime feature. Reactive — re-renders when the mirror changes. */
export const useFeature = (key: FeatureKey): boolean => {
  const stored = useStoredBoolean(STORAGE_KEY[key]);
  return stored ?? brandDefault(key);
};

/** Persist the resolved API value so it survives GC / non-owning screens / cold start. Call from
 *  the query that owns the flag on every success (attendance ← dashboard stats.attendanceEnabled). */
export const mirrorFeature = (key: FeatureKey, value: boolean): void => {
  storage.setBoolean(STORAGE_KEY[key], value);
};

/** Drop every mirrored feature flag — call on logout so the previous user's values can't leak. */
export const clearFeatureFlags = (): void => {
  (Object.keys(STORAGE_KEY) as FeatureKey[]).forEach((k) => storage.remove(STORAGE_KEY[k]));
};
