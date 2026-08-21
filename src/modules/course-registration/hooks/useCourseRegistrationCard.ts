/**
 * State for the course-registration dashboard card: whether to show it at all, which
 * phase it's in, and a live countdown.
 *
 * Mirrors what the legacy iOS dashboard did across `getCourseStatusText()`,
 * `startCountdownTimer()` and `fetchEnrollmentInfo()` — condensed into one hook so the
 * card component stays presentational.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { mirrorFeature, useFeature } from '@core/hooks';
import { logger } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import { crQueryKeys } from '../queries';
import {
  academicId,
  fetchEnrolledSubjects,
  fetchEnrollmentInfo,
} from '../services/courseRegistrationFirestore';
import type {
  CourseRegistrationPhase,
  CourseRegistrationWindow,
  EnrolledSubjectView,
} from '../types';

/**
 * Parses the backend's "yyyy-MM-dd HH:mm:ss" stamps.
 *
 * These carry NO timezone. `new Date("2026-01-07 09:30:00")` is implementation-defined
 * for that form, so it is parsed by hand into the DEVICE's local timezone — which is
 * what the legacy app did (`formatter.timeZone = TimeZone.current`), so a student sees
 * the same countdown on both apps.
 */
export const parseServerTime = (value: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)).getTime();
};

/** "1 day 04:05:06" / "3 days 04:05:06" / "04:05:06" — the legacy label format. */
export const formatCountdown = (msRemaining: number): string => {
  if (msRemaining <= 0) return '00:00:00';
  const total = Math.floor(msRemaining / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  if (days > 1) return `${days} days ${clock}`;
  if (days === 1) return `1 day ${clock}`;
  return clock;
};

export interface CourseRegistrationCardState {
  /** Render nothing when false. */
  visible: boolean;
  phase: CourseRegistrationPhase;
  /** Live countdown to whichever boundary `phase` refers to. */
  countdown: string;
  /** False once the window has passed (and the student wasn't individually re-opened). */
  canEnroll: boolean;
  window: CourseRegistrationWindow | null;
  subjects: EnrolledSubjectView[];
  isLoading: boolean;
}

/**
 * @param win `stats.course_registration`, already mapped, from the DASHBOARD's stats
 *            query. Passed in rather than fetched here so the endpoint is requested
 *            once per home load instead of twice. Null = no registration for this
 *            college, or stats not loaded yet.
 */
export const useCourseRegistrationCard = (
  win: CourseRegistrationWindow | null,
): CourseRegistrationCardState => {
  const profile = useAppSelector(selectAuthProfile);
  const featureOn = useFeature('courseRegistration');

  // The window query OWNS this flag: the API value is the runtime source of truth and
  // the brand default is only the pre-API fallback. See FEATURE_HANDLING.md.
  //
  // `individually_reopened` counts as ON. A student re-opened after the window closed
  // has `should_display_course_registration: 0` but MUST still reach the flow — mirroring
  // only `shouldDisplay` would write false, and the gate would then hide the feature from
  // exactly the student it was re-opened for.
  useEffect(() => {
    if (win)
      mirrorFeature(
        'courseRegistration',
        win.shouldDisplay === 1 || win.individuallyReopened === 1,
      );
  }, [win]);

  const collegeId = profile?.college_id ?? 0;
  const studentId = profile?.user_id ?? 0;
  const semesterId = profile?.semester ?? 0;
  const regId =
    win && collegeId && semesterId ? academicId(collegeId, win.academicYearId, semesterId) : null;

  const enrollmentQ = useQuery({
    queryKey: crQueryKeys.enrollment(regId, studentId),
    queryFn: () => fetchEnrollmentInfo(regId as string, studentId),
    enabled: Boolean(regId) && studentId > 0,
  });

  const enrolled = (enrollmentQ.data?.enrollmentStatus ?? 0) > 0;

  const subjectsQ = useQuery({
    queryKey: crQueryKeys.subjects(regId, studentId),
    queryFn: () => fetchEnrolledSubjects(regId as string, studentId),
    // Only the enrolled card lists subjects — don't read the subcollection otherwise.
    enabled: Boolean(regId) && studentId > 0 && enrolled,
  });

  // Ticks once a second ONLY while a countdown is actually on screen (see the effect
  // below) — a permanent 1s timer on the home screen would re-render the whole
  // dashboard every second for a card that is usually not even visible.
  const [now, setNow] = useState(() => Date.now());

  const { phase, boundary } = useMemo((): {
    phase: CourseRegistrationPhase;
    boundary: number | null;
  } => {
    if (enrolled) return { phase: 'enrolled', boundary: null };
    if (!win) return { phase: 'closed', boundary: null };

    const start = parseServerTime(win.startTime);
    const end = parseServerTime(win.endTime);
    // Prefer the SERVER clock for the open/closed decision — the legacy app compared
    // against the device clock, so a wrong device time could show a closed window as
    // open. Fall back to the device only if the server didn't send one.
    const current = parseServerTime(win.currentServerTime) ?? Date.now();

    if (start === null || end === null) return { phase: 'closed', boundary: null };
    if (current < start) return { phase: 'starts-in', boundary: start };
    if (current < end) return { phase: 'closes-in', boundary: end };
    return { phase: 'closed', boundary: null };
  }, [enrolled, win]);

  useEffect(() => {
    if (boundary === null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [boundary]);

  const countdown = boundary === null ? '00:00:00' : formatCountdown(boundary - now);

  // A student who was individually re-opened can still enrol after the window closed —
  // that is the whole point of the flag.
  const canEnroll =
    phase === 'closes-in' || (phase === 'closed' && win?.individuallyReopened === 1);

  const visible =
    featureOn && Boolean(win) && (win?.shouldDisplay === 1 || win?.individuallyReopened === 1);

  // Dev-only: the card renders nothing when ANY term is false, and from the outside all
  // three failure modes look identical (no card). Print the decision so it is one glance
  // rather than a bisect.
  if (__DEV__) {
    logger.info('[course-registration] card gate', {
      visible,
      featureOn,
      hasWindow: Boolean(win),
      shouldDisplay: win?.shouldDisplay,
      individuallyReopened: win?.individuallyReopened,
      phase,
      enrolled,
    });
  }

  return {
    // Matches the legacy dashboard's gate exactly (MainDashBoardVC.swift):
    //     shouldDisplayCourseRegistration == 1 || individually_reopened == 1
    // `featureOn` is the resolved runtime gate (mirror ?? brand default) so the card
    // stays hidden for colleges the backend turned it off for even before the query
    // lands; the payload is re-checked because the mirror is written asynchronously.
    visible,
    phase,
    countdown,
    canEnroll,
    window: win,
    subjects: subjectsQ.data ?? [],
    isLoading: enrollmentQ.isPending,
  };
};
