/**
 * Launches course registration IN PLACE, from wherever the student tapped.
 *
 * WHY THIS EXISTS: the module also has a launcher ROUTE, but navigating to it meant the
 * student watched an empty screen spin while the token exchange ran, and only then did
 * the native window appear — two transitions for one tap. This runs the same hand-off
 * behind the app's global blocking loader instead, so the tap goes straight from the
 * current screen to the native flow.
 *
 * The route stays for deep links; this is the path every in-app entry point should use.
 */
import { useCallback } from 'react';

import { ensureOnline, hideLoader, showAlert, showLoader } from '@core/utils';

import { armCourseRegistrationClose, notifyCourseRegistrationClosed } from '../closeSignal';
import { courseRegistrationApi } from '../services/courseRegistrationApi';
import { courseRegistrationNative } from '../services/courseRegistrationNative';
import type { CourseRegistrationWindow } from '../types';
import { useOpenCourseRegistration } from './useOpenCourseRegistration';

/** The registration window for this student, or null if the college has none. */
const resolveWindow = (): Promise<CourseRegistrationWindow | null> =>
  courseRegistrationApi.getWindow();

export interface LaunchCourseRegistrationState {
  /** Runs the whole hand-off behind the global loader. Never throws. */
  launch: () => Promise<void>;
}

export const useLaunchCourseRegistration = (): LaunchCourseRegistrationState => {
  const { open } = useOpenCourseRegistration();

  const launch = useCallback(async (): Promise<void> => {
    // BEFORE showLoader, so an offline tap shows the shared offline alert instead of
    // flashing a loader first (the @core/api chokepoint would abort the call anyway).
    if (!ensureOnline()) return;

    showLoader('Opening course registration…');
    try {
      // ALWAYS refetched, never taken from the card's cached copy.
      //
      // `division_id` and `performance_band` decide WHICH Firestore documents the
      // native flow reads. The backend re-assigns them (an id can change between two
      // refreshes), so a cached window sends the student to another division's groups
      // — silently, because a wrong id resolves to an empty collection rather than an
      // error. Same reasoning as re-minting the legacy token on every open: one extra
      // GET is trivial next to enrolling against the wrong cohort.
      const win = await resolveWindow();
      if (!win) {
        showAlert('Course registration isn’t available for your college.');
        return;
      }

      // `open` resolves once the native window has finished presenting, so the loader
      // stays up for the whole exchange and is torn down as the flow appears — no gap
      // where the student is looking at the old screen with nothing happening.
      const failure = await open(win);
      if (failure) {
        showAlert(failure);
        return;
      }

      // The flow is now up. Arm the close signal, then feed it from the native promise —
      // the path that cannot be silently dropped. Deliberately NOT awaited: the loader
      // must come down as the flow appears, not when the student eventually leaves it.
      armCourseRegistrationClose();
      void courseRegistrationNative.whenClosed().then(notifyCourseRegistrationClosed);
    } catch {
      // `open` reports through its return value rather than throwing, and "no
      // registration" is a null result, not an error — so anything here is the window
      // request genuinely failing.
      showAlert('Could not open course registration. Please try again.');
    } finally {
      hideLoader();
    }
  }, [open]);

  return { launch };
};
