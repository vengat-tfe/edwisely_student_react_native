/**
 * LEGACY SESSION — the "legacy token" exchange every ported native feature uses.
 *
 * The ported native UIs (course registration, Feedbacks — see nativefeatures/) are the
 * legacy iOS app's screens, and they expect the legacy student session: a different
 * token, and the student identity keyed the way the legacy backend keys its own data.
 * So on every open we exchange the current app session for a legacy one:
 *
 *   GET {apiBaseUrl}/auth/getLegacyToken     Authorization: Bearer <app access token>
 *   -> { status, message, data: { user_id, college_id, semester_id, …, token } }
 *
 * ONE implementation, shared: moved here from course-registration's services so
 * Feedbacks makes the exact same call instead of a second copy.
 *
 * Differences from the faculty app's equivalent (attendanceApi.ts), which is easy to
 * copy wrong:
 *   - This is a **GET**, not a POST.
 *   - `token` is nested under **`data`**, not at the top level.
 *   - The response carries the whole legacy profile. NOTE it also has
 *     `performance_band` / `academic_year_id` / `division_id`, but those are read off
 *     the student's PROFILE row and have been observed null on a live account. They are
 *     deliberately NOT consumed here — course registration takes its cohort from the
 *     `course_registration` payload instead (see useOpenCourseRegistration).
 */
// Direct path, not the '@core/utils' barrel — same as client.ts, so @core/api never
// pulls in utils modules that themselves import @core/api.
import { logger } from '@core/utils/logger';

import { api } from './request';

const LEGACY_TOKEN_ENDPOINT = '/auth/getLegacyToken';

/** Raw `data` object of the getLegacyToken response. Only the fields we consume. */
interface RawLegacySession {
  token?: string;
  user_id?: number | null;
  college_id?: number | null;
  semester_id?: number | null;
  name?: string | null;
  roll_number?: string | null;
  department_name?: string | null;
}

interface LegacySessionEnvelope {
  status?: number;
  message?: string;
  data?: RawLegacySession;
}

/** The legacy session the native layers need. */
export interface LegacySession {
  /** Legacy JWT. Sent as the Bearer token by the ported legacy-server calls. */
  token: string;
  userId: number;
  collegeId: number;
  semesterId: number;
  name: string;
  rollNumber: string;
  departmentName: string;
}

export class LegacySessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LegacySessionError';
  }
}

/**
 * Fetches a fresh legacy session.
 *
 * Called on EVERY open rather than cached: the native side has no refresh logic, so
 * entering a flow with a token minted seconds ago is what stops a long session from
 * expiring mid-flow.
 *
 * The app's own bearer is attached automatically by the @core/api client.
 *
 * @param purpose Worded into the error message — "Could not start {purpose}." —
 *                e.g. 'a course registration session'.
 * @throws LegacySessionError when the response has no token or no usable identity —
 *         the caller surfaces that as a message instead of opening a half-configured flow.
 */
export const fetchLegacySession = async (purpose = 'your session'): Promise<LegacySession> => {
  const res = await api.get<LegacySessionEnvelope>(LEGACY_TOKEN_ENDPOINT);
  const data = res?.data;

  const token = data?.token;
  if (!token) {
    logger.error(new Error('legacy token missing in getLegacyToken response'), {
      scope: 'fetchLegacySession',
      status: res?.status,
      message: res?.message,
    });
    throw new LegacySessionError(`Could not start ${purpose}. Please try again.`);
  }

  const userId = data?.user_id ?? 0;
  const collegeId = data?.college_id ?? 0;
  const semesterId = data?.semester_id ?? 0;

  // A zero in any of these doesn't fail downstream — it resolves to data that does not
  // exist (course registration's Firestore key `{collegeId}_{academicYearId}_{semesterId}`,
  // the student's document), which the student sees as an empty screen with no
  // explanation. Refuse here instead.
  if (!userId || !collegeId || !semesterId) {
    logger.error(new Error('legacy session missing identity'), {
      scope: 'fetchLegacySession',
      userId,
      collegeId,
      semesterId,
    });
    throw new LegacySessionError('Could not read your college details. Please try again.');
  }

  return {
    token,
    userId,
    collegeId,
    semesterId,
    name: data?.name?.trim() ?? '',
    rollNumber: data?.roll_number ?? '',
    departmentName: data?.department_name ?? '',
  };
};

export const isLegacySessionError = (error: unknown): boolean =>
  error instanceof LegacySessionError;
