/**
 * Opens one of the native feedback flows (Unit / Subjective / General) in place, from
 * wherever the student tapped — the same hand-off course registration uses:
 *
 *   1. `GET /auth/getLegacyToken` (the SHARED `fetchLegacySession` from @core/api)
 *   2. setSession — legacy token + legacy API root + brand colour
 *   3. open — the native flow presents modally
 *   4. whenClosed — resolves when the student leaves; the caller refetches
 *
 * All behind the global blocking loader, so the tap goes straight from the current
 * screen to the native flow.
 */
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { fetchLegacySession, isLegacySessionError, isOfflineError } from '@core/api';
import { env } from '@core/config/env';
import { useTheme } from '@core/theme';
import { ensureOnline, hideLoader, logger, showAlert, showLoader, showToast } from '@core/utils';

import {
  FB_NATIVE_ERROR,
  feedbacksNative,
  isFeedbacksNativeAvailable,
} from '../services/feedbacksNative';
import type { FeedbackOpenParams } from '../types';

/** Native rejections whose message is written for the student (see the bridge). */
const USER_FACING_CODES = new Set<string>([
  FB_NATIVE_ERROR.loadFailed,
  FB_NATIVE_ERROR.empty,
  FB_NATIVE_ERROR.offline,
]);

const nativeCode = (err: unknown): string | undefined => (err as { code?: string } | null)?.code;

export interface OpenFeedbackOptions {
  /** Called once the student leaves the native flow — refetch whatever shows status. */
  onClosed?: () => void;
}

export interface OpenFeedbackState {
  /** True when this build can open the native feedback flows. */
  available: boolean;
  /** Runs the whole hand-off behind the global loader. Never throws. */
  openFeedback: (params: FeedbackOpenParams, options?: OpenFeedbackOptions) => Promise<void>;
}

export const useOpenFeedback = (): OpenFeedbackState => {
  const { colors } = useTheme();

  // PLATFORM: iOS (ported UIKit) + Android (ported native library — nativefeatures/android/
  // feedbacks/, exposed through the same FeedbacksNative bridge). A binary that predates the
  // port (module absent) gets a toast instead of a flow.
  const available =
    (Platform.OS === 'ios' || Platform.OS === 'android') && isFeedbacksNativeAvailable();

  const openFeedback = useCallback(
    async (params: FeedbackOpenParams, options?: OpenFeedbackOptions): Promise<void> => {
      if (!available) {
        showToast('Feedback isn’t available in the app yet');
        return;
      }
      // BEFORE showLoader, so an offline tap shows the shared offline alert instead of
      // flashing a loader first.
      if (!ensureOnline()) return;

      // ONE loader for the whole tap: the NATIVE spinner, from before the token exchange until
      // the flow's first screen has its data. Handing off from RN's loader to the native one
      // always put two on screen at once — RN's <LoaderHost/> holds a 550 ms minimum, and the
      // native spinner draws in its own window above it. RN's loader is only the fallback for
      // a binary that predates the native showLoader method.
      const nativeLoader = await feedbacksNative.showLoader();
      if (!nativeLoader) showLoader('Opening feedback…');
      // Released exactly once (RN's hideLoader is reference-counted).
      let loaderUp = true;
      const releaseLoader = (): void => {
        if (!loaderUp) return;
        loaderUp = false;
        if (nativeLoader) void feedbacksNative.hideLoader();
        else hideLoader();
      };
      try {
        // Minted fresh on every open — the native side has no refresh token, so a token
        // from seconds ago is what keeps a long feedback from expiring halfway.
        const legacy = await fetchLegacySession('your feedback session');

        await feedbacksNative.setSession({
          accessToken: legacy.token,
          legacyApiBaseUrl: env.environment.legacyApiBaseUrl,
          // No points-module flag exists in this app yet; the legacy app enabled it per
          // college bundle. Off → no "Congrats" sheet after a submit.
          pointsModuleEnabled: false,
          primaryColor: colors.primary,
        });

        // From here the bridge owns the native spinner: `open` keeps it up through the survey
        // load, the slide-in and (Unit) the first screen's fetch, and hides it on success or on
        // any rejection. So only RN's fallback loader is released here, never the native one.
        if (nativeLoader) loaderUp = false;
        else releaseLoader();
        await feedbacksNative.open(params);

        // "Student is back" → the caller refetches, so a submit shows as Submitted. The flow
        // is a native modal, so React Navigation focus never fires; the native side reports
        // the close on TWO paths (promise + event) because either can be lost on its own —
        // deliver on whichever arrives first, exactly once. Deliberately NOT awaited: the
        // loader must come down now, not when the student eventually leaves.
        let delivered = false;
        let stopListening = (): void => {};
        const deliverClosed = (): void => {
          if (delivered) return;
          delivered = true;
          stopListening();
          if (__DEV__) logger.info(`[feedbacks] ${params.type} flow closed -> refreshing`);
          options?.onClosed?.();
        };
        stopListening = feedbacksNative.onClosed(deliverClosed);
        void feedbacksNative.whenClosed().then(deliverClosed);
      } catch (err) {
        // The shared api chokepoint already showed the offline alert.
        if (isOfflineError(err)) return;
        // The exchange logged its own detail — just surface the message it chose.
        if (isLegacySessionError(err)) {
          showAlert((err as Error).message);
          return;
        }
        const code = nativeCode(err);
        if (code && USER_FACING_CODES.has(code)) {
          showAlert((err as Error).message);
          return;
        }
        logger.error(err, { scope: 'useOpenFeedback', type: params.type, code });
        showAlert('Could not open feedback. Please try again.');
      } finally {
        releaseLoader();
      }
    },
    [available, colors.primary],
  );

  return { available, openFeedback };
};
