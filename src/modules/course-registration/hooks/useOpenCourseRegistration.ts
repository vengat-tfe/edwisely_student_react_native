/**
 * Gates, hands over the session, and opens the ported native course-registration flow.
 *
 * Sequence: check the runtime feature gate -> push the student session into the native
 * layer -> present the UIKit flow. From that point the native side owns the screen
 * until the user pops past its root, which dismisses back here.
 */
import { useCallback, useState } from 'react';

import { env } from '@core/config/env';
import { useFeature } from '@core/hooks';
import { useTheme } from '@core/theme';
import { logger } from '@core/utils';
import { academicId, fetchEnrollmentInfo } from '../services/courseRegistrationFirestore';
import {
  CR_NATIVE_ERROR,
  courseRegistrationNative,
  isCourseRegistrationNativeAvailable,
} from '../services/courseRegistrationNative';
import { fetchLegacySession, isCourseRegistrationSessionError } from '../services/legacySessionApi';
import type { CourseRegistrationWindow } from '../types';

export interface OpenCourseRegistrationState {
  /**
   * Opens the native flow. RESOLVES TO the user-facing error message when the hand-off
   * failed, or null on success — so callers that don't render this hook's `error` state
   * (the dashboard card opens the flow without navigating anywhere) can still surface
   * the failure instead of the tap silently doing nothing.
   */
  open: (window: CourseRegistrationWindow) => Promise<string | null>;
  isOpening: boolean;
  /** User-facing message when the hand-off failed; null while healthy. */
  error: string | null;
}

/** Reads a native reject's `code` without assuming the error shape. */
const nativeCode = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;

export const useOpenCourseRegistration = (): OpenCourseRegistrationState => {
  const { colors } = useTheme();
  // The runtime gate (API-mirrored `should_display_course_registration` ?? brand
  // default). Checked HERE and not only at the UI entry: the route is mounted from
  // `enabledModules` (a brand-level list) regardless of the flag, so a deep link — or
  // any future caller — could otherwise reach the native flow for a college the
  // backend has turned it off for. This is the last seam before the native present.
  const courseRegistrationOn = useFeature('courseRegistration');
  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(
    async (window: CourseRegistrationWindow): Promise<string | null> => {
      setError(null);

      const fail = (message: string): string => {
        setError(message);
        return message;
      };

      // Feature OFF for this college — never present the native flow. Deliberately
      // BEFORE the native-availability check so the reason reported is the gate.
      if (!courseRegistrationOn) {
        return fail('Course registration isn’t enabled for your college.');
      }

      if (!isCourseRegistrationNativeAvailable()) {
        // Native module absent → the installed binary predates the course-registration port.
        return fail(
          'Course registration isn’t available in this app version. Please update the app.',
        );
      }

      setIsOpening(true);
      try {
        // ── 1. Acquire the LEGACY session. Nothing else happens until this succeeds.
        //
        // This is the gate: `/auth/getLegacyToken` mints the token the legacy flow runs
        // on AND returns the only copy of `performance_band` / `academic_year_id` /
        // `division_id` (the modern /user/v3/getProfile has none of them). Fetched fresh
        // every open, never cached — the native side has no refresh logic, so a token
        // minted seconds ago is what stops a session expiring mid-enrolment, when the
        // student would lose a seat they'd already picked.
        const legacy = await fetchLegacySession();

        // The cohort that keys every Firestore path.
        //
        // Identity (college + semester) comes from the legacy session; the three COHORT
        // values come from `course_registration` and nowhere else. That mirrors the
        // legacy iOS app, which read them only from courseRegistrationData
        // (MainDashboard+GetData.swift writes performanceBand / academicYearID /
        // divisionID straight from it into UserDefaults).
        //
        // getLegacyToken exposes same-named keys off the student's PROFILE row, but they
        // have been observed null there on a live account and are not the registration
        // system's answer — so they are deliberately ignored rather than used as a
        // fallback, which would let a stale profile value point the flow at the wrong
        // cohort.
        const collegeId = legacy.collegeId;
        const semesterId = legacy.semesterId;
        const { academicYearId, divisionId, performanceBand } = window;

        // DEBUG: dump every id resolved for this enroll tap so a "division missing" (or any other
        // gate) is diagnosable — shows what the legacy token + the dashboard window actually returned.
        // Token is not logged (only its presence). Visible in Metro / `adb logcat`.
        logger.info('[course-registration] enroll — resolved ids', {
          legacy: {
            userId: legacy.userId,
            collegeId,
            semesterId,
            name: legacy.name,
            rollNumber: legacy.rollNumber,
            departmentName: legacy.departmentName,
            hasToken: !!legacy.token,
          },
          window: {
            academicYearId,
            divisionId,
            performanceBand,
            startTime: window.startTime,
            endTime: window.endTime,
            enrollmentStatus: window.enrollmentStatus,
            shouldDisplay: window.shouldDisplay,
            dataPopulated: window.dataPopulated,
            registrationsClosed: window.registrationsClosed,
            individuallyReopened: window.individuallyReopened,
          },
        });

        if (!academicYearId) {
          return fail('Course registration isn’t set up for your college yet.');
        }
        if (!divisionId) {
          // Same copy as the native E_NO_DIVISION guard — the backend hasn't finished
          // grouping this student. A normal state, so it isn't logged.
          return fail('Subject grouping is in progress. Please wait!');
        }

        // ── 2. Read the student's own registration doc. It carries two things the
        // native flow needs and the window payload doesn't:
        //   - restrictedGroupIds: groups this student must not be offered. The native
        //     group list filters on it; an empty string means "no restrictions", so a
        //     failed read here would silently SHOW groups that should be hidden.
        //   - enrollmentStatus: the live value. The window payload's copy can be stale
        //     by the time the student taps, and it decides whether the flow opens on
        //     the group picker or straight on faculty selection.
        // The doc is absent until the student first enrols — a normal state, so `null`
        // falls back to "not enrolled, nothing restricted" exactly like the legacy app.
        const regId = academicId(collegeId, academicYearId, semesterId);

        // The single most useful line when the flow shows no groups: every Firestore
        // path in the feature hangs off this key, and a wrong segment resolves to a
        // document that simply doesn't exist rather than erroring.
        logger.info('[course-registration] cohort', {
          academicId: regId,
          collegeId,
          academicYearId,
          semesterId,
          divisionId,
          performanceBand,
          studentId: legacy.userId,
          groupsPath: `course_registration_division_group_students/${regId}/divisions/${divisionId}/groups`,
          studentPath: `course_registration_students/${regId}/students/${legacy.userId}`,
        });

        const enrollment = await fetchEnrollmentInfo(regId, legacy.userId);

        // ── 3. Hand the session over. Identity comes from the LEGACY response, not the
        // app profile: it is the same record the legacy backend keys its own data on,
        // so using it end-to-end removes any chance of the two drifting.
        await courseRegistrationNative.setSession(
          {
            userId: legacy.userId,
            collegeId,
            semesterId,
            name: legacy.name,
            departmentName: legacy.departmentName,
            rollNumber: legacy.rollNumber,
            accessToken: legacy.token,
            performanceBand,
            academicYearId,
            divisionId,
          },
          colors.primary,
          env.environment.appEnvironment,
        );

        await courseRegistrationNative.open({
          endTime: window.endTime,
          startTime: window.startTime,
          enrollmentStatus: enrollment?.enrollmentStatus ?? window.enrollmentStatus,
          restrictedGroupIds: enrollment?.restrictedGroupIds ?? '',
          individuallyReopened: window.individuallyReopened,
        });
        return null;
      } catch (err) {
        // The backend hasn't finished grouping this student yet. Legacy copy, kept
        // verbatim — it is a normal state, not a fault, so it isn't logged.
        if (nativeCode(err) === CR_NATIVE_ERROR.noDivision) {
          return fail('Subject grouping is in progress. Please wait!');
        }
        // The legacy-session exchange failed. It already logged the detail (and a 401
        // on it is handled by the shared api client's refresh/logout seam), so don't
        // double-report — just surface the message it chose.
        if (isCourseRegistrationSessionError(err)) {
          return fail((err as Error).message);
        }
        logger.error(err, { scope: 'useOpenCourseRegistration', code: nativeCode(err) });
        return fail('Could not open course registration. Please try again.');
      } finally {
        setIsOpening(false);
      }
    },
    // `courseRegistrationOn` must be a dep: useFeature is reactive, so a mid-session
    // flip has to rebuild this callback — otherwise a stale closure keeps the old gate.
    [courseRegistrationOn, colors.primary],
  );

  return { open, isOpening, error };
};
