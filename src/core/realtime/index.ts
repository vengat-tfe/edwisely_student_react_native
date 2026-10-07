/**
 * REALTIME SEAM — public barrel (Centrifugo). Modules import from '@core/realtime'
 * and NEVER touch the `centrifuge` SDK (ESLint bans it inside src/modules). One client
 * for the whole app session; channels are built by the backend from intent.
 *
 * Usage in a screen:
 *   useRealtimeSubscription(
 *     { featureId: 3, scope: 'activity', activityId: testId },
 *     { onEvent: (e) => applyPayload(e), onGap: () => qc.invalidateQueries({ queryKey }) },
 *   );
 *
 * See REALTIME.md for the full contract.
 */
export { realtime } from './client';
export { useRealtimeSubscription } from './useRealtimeSubscription';
export { useRealtimeChannel } from './useRealtimeChannel';
export { useRealtimeLifecycle } from './lifecycle';
export type {
  RealtimeClient,
  RealtimeEnvelope,
  RealtimeState,
  SubIntent,
  SubScope,
  SubscriptionHandlers,
  Unsubscribe,
} from './types';
