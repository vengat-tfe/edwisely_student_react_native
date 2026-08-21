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
import { NativeEventEmitter, NativeModules } from 'react-native';

import { logger } from '@core/utils';

import type { CourseRegistrationOpenParams, CourseRegistrationSession } from '../types';

/** Event the native side fires once the flow is dismissed. */
const CLOSED_EVENT = 'courseRegistrationClosed';

interface CourseRegistrationNativeSpec {
  setSession: (session: CourseRegistrationSession & Record<string, unknown>) => Promise<void>;
  clearSession: () => Promise<void>;
  open: (params: CourseRegistrationOpenParams) => Promise<void>;
  /** Resolves when the flow is dismissed. Absent on a binary predating that method. */
  whenClosed?: () => Promise<void>;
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

  /**
   * Resolves once the flow is dismissed — the primary "student is back" signal.
   *
   * Preferred over the event because a promise is settled by the bridge that created it
   * and so cannot be dropped, whereas an event depends on the JS listener still being
   * mounted and (on iOS) on `addListener` having reached the same module instance.
   *
   * Never rejects: callers use it only to trigger a refetch. Resolves immediately on a
   * binary that predates the method, so the caller falls through to its own handling
   * rather than hanging forever.
   */
  whenClosed: async (): Promise<void> => {
    if (!native?.whenClosed) return;
    try {
      await native.whenClosed();
    } catch (error) {
      logger.error(error, { scope: 'courseRegistrationNative.whenClosed' });
    }
  },

  /** True when the binary exposes the promise-based close signal. */
  supportsWhenClosed: (): boolean => typeof native?.whenClosed === 'function',

  /**
   * Subscribes to the "flow dismissed" event. Returns an unsubscribe.
   *
   * `open` resolves when the flow is PRESENTED, not when it closes, so this is the only
   * signal that the student is back — and the only way to know their enrolment may have
   * changed (it's a Firestore write made by the native side).
   *
   * Neither platform gives JS this for free: on iOS the flow is a modal presented OVER
   * the RN root, so React Navigation's focus events never fire; on Android it is a
   * separate Activity started without a result. Each bridge derives the moment its own
   * way — iOS from the dismiss completion, Android from the host activity resuming —
   * and emits the same event name.
   *
   * No-ops on a pre-port binary so callers need no platform branch.
   */
  onClosed: (listener: () => void): (() => void) => {
    if (!native) return () => {};
    const emitter = new NativeEventEmitter(
      native as unknown as ConstructorParameters<typeof NativeEventEmitter>[0],
    );
    const sub = emitter.addListener(CLOSED_EVENT, listener);
    return () => sub.remove();
  },
};
