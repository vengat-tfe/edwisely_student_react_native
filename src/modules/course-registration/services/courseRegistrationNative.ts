/**
 * Thin, typed wrapper over the `CourseRegistrationNative` bridge module.
 *
 * The native side is the ported feature on BOTH platforms — UIKit on iOS
 * (nativefeatures/ios/courseregistration/) and the ported Gradle library on Android
 * (nativefeatures/android/courseregistration/), both bridged as the SAME JS module
 * name `CourseRegistrationNative` with identical setSession/clearSession/open methods.
 * This file is the ONLY place in JS that touches NativeModules for it.
 *
 * When the module is absent (a binary that predates the port), every call degrades to a
 * clear, catchable error instead of the confusing "null is not an object" crash, so
 * shared JS (the dashboard card, feature gates) can keep referencing the module safely.
 */
import { NativeModules } from 'react-native';

import { logger } from '@core/utils';

import type { CourseRegistrationOpenParams, CourseRegistrationSession } from '../types';

interface CourseRegistrationNativeSpec {
  setSession: (session: CourseRegistrationSession & Record<string, unknown>) => Promise<void>;
  clearSession: () => Promise<void>;
  open: (params: CourseRegistrationOpenParams) => Promise<void>;
}

const native = NativeModules.CourseRegistrationNative as CourseRegistrationNativeSpec | undefined;

/** True when the native feature is actually present in this binary (iOS or Android). */
export const isCourseRegistrationNativeAvailable = (): boolean => native != null;

const unavailable = (action: string): Error =>
  new Error(
    `Course registration native module missing while trying to ${action}. ` +
      'The binary predates the port — run `npx expo prebuild --clean` and rebuild.',
  );

/**
 * Native error codes the bridge can reject with. Surfaced so callers can tell the
 * "backend hasn't grouped this student yet" case (which has its own copy, straight
 * from the legacy app) apart from a real failure.
 */
export const CR_NATIVE_ERROR = {
  noDivision: 'E_NO_DIVISION',
  noSession: 'E_NO_SESSION',
  noUser: 'E_NO_USER',
  noCollege: 'E_NO_COLLEGE',
  noSemester: 'E_NO_SEMESTER',
  noToken: 'E_NO_TOKEN',
} as const;

export const courseRegistrationNative = {
  /**
   * Hands the student session to the native layer. Must resolve before `open` — the
   * native side rejects with E_NO_SESSION otherwise.
   *
   * @param primaryColor brand hex (e.g. '#5D65FF') used for native alert tints.
   * @param lambdaEnv    'test' | 'prod' | 'vapt' — stage for the slot-counter Lambdas.
   */
  setSession: async (
    session: CourseRegistrationSession,
    primaryColor: string,
    lambdaEnv: string,
  ): Promise<void> => {
    if (!native) throw unavailable('set the course registration session');
    await native.setSession({ ...session, primaryColor, lambdaEnv });
  },

  /** Called on logout so no student identity survives into the next session. */
  clearSession: async (): Promise<void> => {
    // Deliberately silent when absent: logout must never fail because a native
    // module is missing (Android, or a pre-port binary).
    if (!native) return;
    try {
      await native.clearSession();
    } catch (error) {
      logger.error(error, { scope: 'courseRegistrationNative.clearSession' });
    }
  },

  /** Presents the ported flow modally over the RN root. */
  open: async (params: CourseRegistrationOpenParams): Promise<void> => {
    if (!native) throw unavailable('open course registration');
    await native.open(params);
  },
};
