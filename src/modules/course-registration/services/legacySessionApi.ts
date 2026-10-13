/**
 * Course-registration SESSION acquisition — the "legacy token" exchange.
 *
 * The exchange itself (`GET /auth/getLegacyToken`) now lives in `@core/api`
 * (`src/core/api/legacySession.ts`) because Feedbacks makes the same call. This file
 * keeps course registration's existing names and wording so its callers and the
 * module's public exports are unchanged.
 */
import {
  fetchLegacySession as fetchCoreLegacySession,
  isLegacySessionError,
  LegacySessionError,
  type LegacySession,
} from '@core/api';

export type { LegacySession };

/** Same class as the core one — kept under the old name for existing imports. */
export const CourseRegistrationSessionError = LegacySessionError;

/** Fetches a fresh legacy session. See `@core/api` fetchLegacySession. */
export const fetchLegacySession = (): Promise<LegacySession> =>
  fetchCoreLegacySession('a course registration session');

export const isCourseRegistrationSessionError = isLegacySessionError;
