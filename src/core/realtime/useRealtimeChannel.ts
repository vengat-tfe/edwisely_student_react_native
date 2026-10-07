// Feature-facing hook: subscribe a realtime channel for as long as the component is
// MOUNTED — held across navigation focus changes. The single client stays up regardless.
import { useEffect, useRef } from 'react';

import { realtime } from './client';
import type { SubIntent, SubscriptionHandlers } from './types';

const intentKey = (i: SubIntent | null): string =>
  i ? `${i.featureId}:${i.scope}:${i.activityId ?? ''}:${i.studentId ?? ''}` : '';

/**
 * MOUNT-scoped subscription — held for as long as the component is mounted,
 * across navigation focus changes.
 *
 * Use this for a channel that must outlive the screen the user is looking at:
 * a feature-wide feed mounted on the module's navigator keeps delivering while
 * the user drills into a detail screen (pushing a screen BLURS the one below it,
 * which is exactly when `useRealtimeSubscription` would release the channel).
 *
 * For per-screen channels prefer `useRealtimeSubscription` — releasing on blur is
 * the right behaviour there.
 */
export const useRealtimeChannel = <P = unknown>(
  intent: SubIntent | null,
  handlers: SubscriptionHandlers<P>,
  enabled = true,
): void => {
  // Handlers are read through a ref so a new inline object each render doesn't
  // resubscribe — only the intent identity and `enabled` do.
  const hRef = useRef(handlers);
  hRef.current = handlers;
  const key = intentKey(intent);

  useEffect(() => {
    if (!enabled || !intent) return undefined;
    return realtime.subscribe<P>(intent, {
      onEvent: (e) => hRef.current.onEvent(e),
      onGap: () => hRef.current.onGap?.(),
      onError: (err) => hRef.current.onError?.(err),
    });
    // Re-subscribe only when the intent identity or enabled flag changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
};
