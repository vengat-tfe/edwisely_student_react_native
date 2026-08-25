/**
 * Course registration WINDOW data — the `course_registration_data` payload that says
 * whether to show the card, when the window opens/closes, and which academic
 * year / division / performance band this student belongs to.
 *
 * SOURCE: the backend added `course_registration` to the EXISTING dashboard stats
 * section — the same call that already carries `attendance_enabled`:
 *
 *   GET {dashboardV2}/getDashboardSectionData?tab=student_home&section=stats&view=full
 *   -> { status, message, data: { stats: { …, course_registration: {…} | null } } }
 *
 * It is `null` for a college with no registration configured — a normal state, not an
 * error, and the reason this throws rather than returning a partial window.
 *
 * (The legacy iOS app read the same payload off `dashboard/v4/getDashboardData`, which
 * needs four ids this app's session doesn't carry — hence the move.)
 *
 * ⚠️ This issues its OWN request rather than reusing the dashboard module's stats query.
 * A module may not reach past another module's barrel, and dashboard's exports only its
 * module definition. It is one small GET on home load, alongside the dozen the dashboard
 * already makes. If that ever matters, the fix is to have the dashboard map the field and
 * pass it down as a prop.
 *
 * When the payload is absent (a college with no registration configured) this returns
 * `null` — NOT an error.
 *
 * ⚠️ It used to throw a typed error for that case, which was wrong: @core/api's shared
 * queryCache routes any non-ApiError to the global popup (`shouldPopup` ends with
 * `return true` for unexpected errors), so every dashboard load on a college without
 * registration raised "Something went wrong". A normal, expected state must not be an
 * exception.
 */
import { apiFor } from '@core/api';
import { env } from '@core/config/env';
import { logger } from '@core/utils';

import type { CourseRegistrationWindow } from '../types';

/** Raw backend shape (snake_case). Fields are optional because a partially-configured
 *  college can omit any of them; see the mapper's note on nullish-coalescing. */
interface RawCourseRegistrationData {
  start_time?: string | null;
  end_time?: string | null;
  current_server_time?: string | null;
  should_display_course_registration?: number | null;
  enrollment_status?: number | null;
  registrations_closed?: number | null;
  data_populated?: number | null;
  individually_reopened?: number | null;
  performance_band?: number | null;
  academic_year_id?: number | null;
  division_id?: number | null;
}

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

/** Same gateway + section the dashboard's own stats query uses. */
const CR_WINDOW_PATH = '/getDashboardSectionData?tab=student_home&section=stats&view=full';

/** Key carrying the registration payload inside the `stats` section object.
 *  NOTE: `course_registration` — NOT `course_registration_data`, which is what the
 *  legacy v4 dashboard called it. */
const CR_WINDOW_KEY = 'course_registration';

const E = env.environment.appEnvironment;
const dash = apiFor(`https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/${E}`);

/**
 * Maps the backend payload to the view model.
 *
 * Every field is nullish-coalesced, never `||`: an explicit `0` from the backend
 * (registration closed, not enrolled, band 0) is MEANINGFUL and must not fall back to
 * a default — that distinction is the same one FEATURE_HANDLING.md calls out for
 * feature flags.
 */
export const mapCourseRegistrationWindow = (
  raw: RawCourseRegistrationData,
): CourseRegistrationWindow => ({
  startTime: raw.start_time ?? '',
  endTime: raw.end_time ?? '',
  currentServerTime: raw.current_server_time ?? '',
  shouldDisplay: raw.should_display_course_registration ?? 0,
  enrollmentStatus: raw.enrollment_status ?? 0,
  registrationsClosed: raw.registrations_closed ?? 0,
  dataPopulated: raw.data_populated ?? 0,
  individuallyReopened: raw.individually_reopened ?? 0,
  // The legacy app defaulted a missing band to 1 at every read site; keep that.
  performanceBand: raw.performance_band ?? 1,
  academicYearId: raw.academic_year_id ?? 0,
  divisionId: raw.division_id ?? 0,
});

/** The `stats` section is a keyed object; the registration payload is one of its keys. */
type RawStatsSection = Record<string, unknown>;

/** Key carrying the registration payload — exported so the dashboard, which already
 *  fetches this section, can pull the same field without duplicating the string. */
export const COURSE_REGISTRATION_STATS_KEY = CR_WINDOW_KEY;

/**
 * Maps the raw `stats.course_registration` value, whatever it is, to a window or null.
 *
 * Exported so the DASHBOARD can map it from its own stats response: that module already
 * fetches this exact endpoint for Quick stats, and having this module fetch it again was
 * a duplicate request on every home load.
 */
export const readCourseRegistrationWindow = (raw: unknown): CourseRegistrationWindow | null => {
  if (!raw || typeof raw !== 'object') return null;
  if (__DEV__) logger.info('[course-registration] window payload', raw);
  return mapCourseRegistrationWindow(raw as RawCourseRegistrationData);
};

export const courseRegistrationApi = {
  /**
   * The registration window for the logged-in student, or `null` when this college has
   * no registration configured (`course_registration: null`).
   */
  getWindow: async (): Promise<CourseRegistrationWindow | null> => {
    const res = await dash.get<Envelope<{ stats?: RawStatsSection }>>(CR_WINDOW_PATH);
    const raw = res?.data?.stats?.[CR_WINDOW_KEY];

    // Absent or null for a college with no registration. A normal answer, so it is a
    // null RESULT — not a throw, which the global query-error popup would surface as
    // "Something went wrong" on every dashboard load.
    if (!raw || typeof raw !== 'object') return null;

    // Dev-only: the field names below are transcribed from the legacy iOS
    // `CourseRegistrationData` Codable. If the backend ever ships a different casing or
    // nesting, every value silently maps to 0/'' and the card just looks wrong — this
    // makes the actual payload visible the first time real data arrives.
    if (__DEV__) logger.info('[course-registration] window payload', raw);

    return mapCourseRegistrationWindow(raw as RawCourseRegistrationData);
  },
};
