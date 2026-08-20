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

import { courseRegistrationApi } from '../services/courseRegistrationApi';
import type { CourseRegistrationWindow } from '../types';
import { useOpenCourseRegistration } from './useOpenCourseRegistration';

/** The registration window for this student, or null if the college has none. */
const resolveWindow = (): Promise<CourseRegistrationWindow | null> =>
  courseRegistrationApi.getWindow();

export interface LaunchCourseRegistrationState {
  /**
   * Runs the whole hand-off behind the global loader. Never throws.
   *
   * @param known pass an already-loaded window (the dashboard card has one) to skip the
   *              refetch. Omit it from entry points that don't, like the nav drawer.
   */
  launch: (known?: CourseRegistrationWindow) => Promise<void>;
}

export const useLaunchCourseRegistration = (): LaunchCourseRegistrationState => {
  const { open } = useOpenCourseRegistration();

  const launch = useCallback(
    async (known?: CourseRegistrationWindow): Promise<void> => {
      // BEFORE showLoader, so an offline tap shows the shared offline alert instead of
      // flashing a loader first (the @core/api chokepoint would abort the call anyway).
      if (!ensureOnline()) return;

      showLoader('Opening course registration…');
      try {
        const win = known ?? (await resolveWindow());
        if (!win) {
          showAlert('Course registration isn’t available for your college.');
          return;
        }

        // `open` resolves once the native window has finished presenting, so the loader
        // stays up for the whole exchange and is torn down as the flow appears — no gap
        // where the student is looking at the old screen with nothing happening.
        const failure = await open(win);
        if (failure) showAlert(failure);
      } catch {
        // `open` reports through its return value rather than throwing, and "no
        // registration" is a null result, not an error — so anything here is the window
        // request genuinely failing.
        showAlert('Could not open course registration. Please try again.');
      } finally {
        hideLoader();
      }
    },
    [open],
  );

  return { launch };
};
