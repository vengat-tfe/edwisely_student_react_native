/**
 * Thin, typed wrapper over the `FeedbacksNative` bridge module — the ONLY place in JS
 * that touches NativeModules for Feedbacks. Same shape as courseRegistrationNative.
 *
 * PLATFORM: iOS (ported UIKit, nativefeatures/ios/feedbacks/) and Android (ported native
 * library, nativefeatures/android/feedbacks/) — both expose the same `FeedbacksNative`
 * bridge. On a binary that predates the port `NativeModules.FeedbacksNative` is undefined and
 * `isFeedbacksNativeAvailable()` is false; callers gate on that and show a toast instead.
 */
import { NativeEventEmitter, NativeModules } from 'react-native';

import { logger } from '@core/utils';

import type { FeedbackOpenParams, FeedbacksSession } from '../types';

/** Event the native side fires once a flow is dismissed. */
const CLOSED_EVENT = 'feedbacksClosed';

interface FeedbacksNativeSpec {
  setSession: (session: FeedbacksSession) => Promise<void>;
  clearSession: () => Promise<void>;
  open: (params: FeedbackOpenParams) => Promise<void>;
  whenClosed: () => Promise<void>;
  /** Absent on a binary built before these were added. */
  showLoader?: () => Promise<void>;
  hideLoader?: () => Promise<void>;
}

const native = NativeModules.FeedbacksNative as FeedbacksNativeSpec | undefined;

/** True when the native feature is present in this binary (iOS/Android builds after the port). */
export const isFeedbacksNativeAvailable = (): boolean => native != null;

const unavailable = (action: string): Error =>
  new Error(
    `Feedbacks native module missing while trying to ${action}. ` +
      'The binary predates the port — run `npx expo prebuild --clean` and rebuild.',
  );

/** Codes the bridge rejects with (see FeedbacksNativeModule.swift). */
export const FB_NATIVE_ERROR = {
  noSession: 'E_NO_SESSION',
  noToken: 'E_NO_TOKEN',
  noBaseUrl: 'E_NO_BASE_URL',
  badParams: 'E_BAD_PARAMS',
  loadFailed: 'E_LOAD_FAILED',
  empty: 'E_EMPTY',
  offline: 'E_OFFLINE',
} as const;

export const feedbacksNative = {
  /** Hands the legacy session to the native layer. Must resolve before `open`. */
  setSession: async (session: FeedbacksSession): Promise<void> => {
    if (!native) throw unavailable('set the feedbacks session');
    await native.setSession(session);
  },

  /**
   * The native spinner, for the WHOLE open hand-off (see useOpenFeedback). Returns false
   * on a binary that predates these methods, so the caller can fall back to RN's loader.
   * Never throws.
   */
  showLoader: async (): Promise<boolean> => {
    if (!native?.showLoader) return false;
    try {
      await native.showLoader();
      return true;
    } catch (error) {
      logger.error(error, { scope: 'feedbacksNative.showLoader' });
      return false;
    }
  },

  hideLoader: async (): Promise<void> => {
    if (!native?.hideLoader) return;
    try {
      await native.hideLoader();
    } catch (error) {
      logger.error(error, { scope: 'feedbacksNative.hideLoader' });
    }
  },

  /** Called on logout so no legacy token survives into the next session. */
  clearSession: async (): Promise<void> => {
    // Silent when absent: logout must never fail because a native module is missing.
    if (!native) return;
    try {
      await native.clearSession();
    } catch (error) {
      logger.error(error, { scope: 'feedbacksNative.clearSession' });
    }
  },

  /**
   * Presents one flow modally over the RN root. Resolves once it is PRESENTED (for
   * `general`, after its questions have loaded); rejects with an FB_NATIVE_ERROR code.
   */
  open: async (params: FeedbackOpenParams): Promise<void> => {
    if (!native) throw unavailable('open feedback');
    await native.open(params);
  },

  /**
   * Resolves once the flow is dismissed — the "student is back" signal (the flow is a
   * native modal over the RN root, so React Navigation focus events never fire).
   * Never rejects: callers only use it to trigger a refetch.
   */
  whenClosed: async (): Promise<void> => {
    if (!native) return;
    try {
      await native.whenClosed();
    } catch (error) {
      logger.error(error, { scope: 'feedbacksNative.whenClosed' });
    }
  },

  /**
   * Subscribes to the "flow dismissed" EVENT. Returns an unsubscribe. The second close
   * path, next to `whenClosed` — neither is reliable alone (see course-registration's
   * closeSignal.ts), so useOpenFeedback listens to both and delivers once.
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
