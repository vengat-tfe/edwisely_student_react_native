/**
 * Course-registration SESSION acquisition — the "legacy token" exchange.
 *
 * The ported course-registration UI is the legacy iOS app's, and it expects the legacy
 * student session — a different token, and the student identity keyed the way the
 * legacy backend keys its own data. So on every open we exchange the current app
 * session for a legacy one:
 *
 *   GET {apiBaseUrl}/auth/getLegacyToken     Authorization: Bearer <app access token>
 *   -> { status, message, data: { user_id, college_id, semester_id, …, token } }
 *
 * The native flow only opens AFTER this succeeds — a partial session would build
 * Firestore paths out of zeros and show a silently empty screen.
 *
 * Differences from the faculty app's equivalent (attendanceApi.ts), which is easy to
 * copy wrong:
 *   - This is a **GET**, not a POST.
 *   - `token` is nested under **`data`**, not at the top level.
 *   - The response carries the whole legacy profile. NOTE it also has
 *     `performance_band` / `academic_year_id` / `division_id`, but those are read off
 *     the student's PROFILE row and have been observed null on a live account. They are
 *     deliberately NOT consumed here — the registration cohort comes from the
 *     `course_registration` payload, which is what the legacy iOS app used. See
 *     useOpenCourseRegistration.
 */
import { api } from '@core/api';
import { logger } from '@core/utils';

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

/** The legacy session the native layer needs. */
export interface LegacySession {
  /** Legacy JWT. Held by the native side for parity with the legacy app. */
  token: string;
  userId: number;
  collegeId: number;
  semesterId: number;
  name: string;
  rollNumber: string;
  departmentName: string;
}

export class CourseRegistrationSessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CourseRegistrationSessionError';
  }
}

/**
 * Fetches a fresh legacy session.
 *
 * Called on EVERY open rather than cached: the native side has no refresh logic, so
 * entering the flow with a token minted seconds ago is what stops a long session from
 * expiring mid-enrolment — the worst possible moment, since the student would lose a
 * seat they had already selected.
 *
 * The app's own bearer is attached automatically by the @core/api client.
 *
 * @throws CourseRegistrationSessionError when the response has no token or no usable
 *         identity — the caller surfaces that as a message instead of opening a flow
 *         that would read an empty Firestore tree.
 */
export const fetchLegacySession = async (): Promise<LegacySession> => {
  const res = await api.get<LegacySessionEnvelope>(LEGACY_TOKEN_ENDPOINT);
  const data = res?.data;

  const token = data?.token;
  if (!token) {
    logger.error(new Error('legacy token missing in getLegacyToken response'), {
      scope: 'fetchLegacySession',
      status: res?.status,
      message: res?.message,
    });
    throw new CourseRegistrationSessionError(
      'Could not start a course registration session. Please try again.',
    );
  }

  const userId = data?.user_id ?? 0;
  const collegeId = data?.college_id ?? 0;
  const semesterId = data?.semester_id ?? 0;

  // collegeId + semesterId are two of the three segments of the Firestore key
  // `{collegeId}_{academicYearId}_{semesterId}` (the middle one comes from
  // `course_registration`), and userId addresses the student's document. A zero in any
  // of them doesn't fail at the Firestore layer — it resolves to a document that does
  // not exist, which the student sees as an empty screen with no explanation.
  if (!userId || !collegeId || !semesterId) {
    logger.error(new Error('legacy session missing identity'), {
      scope: 'fetchLegacySession',
      userId,
      collegeId,
      semesterId,
    });
    throw new CourseRegistrationSessionError(
      'Could not read your college details. Please try again.',
    );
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

export const isCourseRegistrationSessionError = (error: unknown): boolean =>
  error instanceof CourseRegistrationSessionError;
