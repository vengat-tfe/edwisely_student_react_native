// Realtime nudges for Feedback (mirrors the web's useFeedbackRealtime). Goes through the
// `@core/realtime` seam only. REST stays the source of truth: an event never carries
// answer data, it only says "go refetch" — so callers invalidate/refetch, never patch.
import { useCallback, useEffect, useRef } from 'react';

import { realtime, useRealtimeSubscription } from '@core/realtime';

// features.id 49 → the backend resolves it to the "feedback" Centrifugo namespace
// (realtime_token.py _FEATURE_NS_OVERRIDE). Must match the web's FEEDBACK_FEATURE_ID.
const FEEDBACK_FEATURE_ID = 49;

// Campaign-room events that can change what THIS student sees. response_submitted/updated
// fire for every classmate's submit (no student id), so reacting would make every idle
// student refetch per submit — deliberately ignored, same as the web.
const CAMPAIGN_LEVEL_EVENTS = new Set([
  'feedback.closed',
  'feedback.deleted',
  'feedback.audience_changed',
]);

/** Personal-inbox payload of a faculty reopen (names this one student). */
export interface FeedbackReopenedPayload {
  feedback_id?: string;
  title?: string;
  college_subject_mapping_id?: number;
}

/** Collapses a burst of calls into one trailing call `delayMs` after the first. */
export const useCoalesced = (fn: () => void, delayMs = 2000): (() => void) => {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      fnRef.current();
    }, delayMs);
  }, [delayMs]);
};

/**
 * Subscribe (while the screen is focused) to one campaign's room and call `onChange` when
 * it closes / is deleted / its audience changes. `feedbackId` null = don't subscribe.
 * A missed-message gap, and every (re)subscribe, also call `onChange` (REST reconcile).
 */
export const useFeedbackCampaignEvents = (
  feedbackId: string | null | undefined,
  onChange: () => void,
): void => {
  useRealtimeSubscription(
    feedbackId
      ? { featureId: FEEDBACK_FEATURE_ID, scope: 'activity', activityId: feedbackId }
      : null,
    {
      onEvent: (e) => {
        if (CAMPAIGN_LEVEL_EVENTS.has(e.type)) onChange();
      },
      onGap: onChange,
      // The channel is live — on the FIRST subscribe AND after every reconnect. A
      // publication can land before the subscribe completes, or while the socket was
      // down, and Centrifugo replays nothing to a fresh subscription — so reconcile
      // once from REST here (event-driven, not polling) and nothing is missed.
      onSubscribed: onChange,
    },
  );
};

/**
 * Always-on (not focus-scoped): a faculty reopen lands on the student's personal notify
 * inbox, which the client auto-subscribes on connect — so it reaches the student on any
 * screen, even before they've opened a campaign.
 */
export const useFeedbackReopened = (onReopened: (p: FeedbackReopenedPayload) => void): void => {
  const ref = useRef(onReopened);
  ref.current = onReopened;
  useEffect(
    () =>
      realtime.onNotify((e) => {
        if (e.type === 'feedback.response_reopened') {
          ref.current((e.payload ?? {}) as FeedbackReopenedPayload);
        }
      }),
    [],
  );
};
