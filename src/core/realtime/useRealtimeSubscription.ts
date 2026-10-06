// Feature-facing hook: subscribe a realtime channel WHILE the screen is focused.
// Built on useFocusEffect so the channel is released on blur AND unmount — a screen
// you navigate away from (even if it stays mounted in the stack) frees its channel,
// and re-subscribes when you return. The single client stays up regardless.
import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { realtime } from './client';
import type { SubIntent, SubscriptionHandlers } from './types';

const intentKey = (i: SubIntent | null): string =>
  i ? `${i.featureId}:${i.scope}:${i.activityId ?? ''}:${i.studentId ?? ''}` : '';

/**
 * @param intent   what to subscribe to (null = don't subscribe yet, e.g. id not ready)
 * @param handlers onEvent (apply payload) + onGap (silent REST refetch) + onError
 * @param enabled  extra gate on top of focus (default true)
 */
export const useRealtimeSubscription = <P = unknown>(
  intent: SubIntent | null,
  handlers: SubscriptionHandlers<P>,
  enabled = true,
): void => {
  // Latest handlers via ref so a re-render doesn't churn the subscription.
  const hRef = useRef(handlers);
  hRef.current = handlers;
  const key = intentKey(intent);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !intent) return undefined;
      const unsubscribe = realtime.subscribe<P>(intent, {
        onEvent: (e) => hRef.current.onEvent(e),
        onGap: () => hRef.current.onGap?.(),
        onSubscribed: () => hRef.current.onSubscribed?.(),
        // Only forward presence when the screen asked for it — the client fetches a presence
        // snapshot solely for channels with a presence subscriber, so other screens pay nothing.
        ...(handlers.onPresence
          ? { onPresence: (ids: string[]) => hRef.current.onPresence?.(ids) }
          : {}),
        onError: (err) => hRef.current.onError?.(err),
      });
      return unsubscribe;
      // Re-subscribe only when the intent identity or enabled flag changes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, enabled]),
  );
};
