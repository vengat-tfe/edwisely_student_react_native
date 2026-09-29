/**
 * Runs `handler` whenever the native course-registration flow is dismissed.
 *
 * The flow is a native modal presented OVER the RN root, so React Navigation's focus
 * events and AppState never fire — this native event is the only signal the student came
 * back, and therefore the only cue that their enrolment may have changed.
 *
 * Exposed as a hook because the data that goes stale is owned elsewhere: the registration
 * WINDOW rides on the dashboard's stats query, so the dashboard has to be the one to
 * refetch it.
 *
 * No-ops on Android and on a pre-port binary.
 */
import { useEffect, useRef } from 'react';

import { logger } from '@core/utils';

import { notifyCourseRegistrationClosed, subscribeCourseRegistrationClosed } from '../closeSignal';
import { courseRegistrationNative } from '../services/courseRegistrationNative';

export const useCourseRegistrationClosed = (handler: () => void): void => {
  // Kept in a ref so a caller passing an inline arrow doesn't resubscribe every render.
  const ref = useRef(handler);
  ref.current = handler;

  // Pipe the native EVENT into the shared signal. Harmless when the promise already
  // reported this close — the signal collapses both into one notification.
  useEffect(() => courseRegistrationNative.onClosed(notifyCourseRegistrationClosed), []);

  useEffect(
    () =>
      subscribeCourseRegistrationClosed(() => {
        // Confirms the signal reached JS. Without it, "the refresh didn't happen" is
        // ambiguous between nothing firing and the handler running but the refetch
        // being a no-op.
        if (__DEV__) logger.info('[course-registration] flow closed -> refreshing');
        ref.current();
      }),
    [],
  );
};
