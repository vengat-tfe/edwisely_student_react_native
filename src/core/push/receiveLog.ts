// Dev-only log of every RECEIVED push (full RemoteMessage: notification + data + ids). logger.debug
// is a no-op in release builds, so nothing is printed in production.
//   • foreground → called from NotificationBanner's onMessage subscription
//   • background / killed → registerBackgroundPushHandler(), called once from index.ts
// ⚠️ PLATFORM: on iOS a backgrounded/killed receive only reaches JS when the push carries
// `content-available: 1`; otherwise iOS just shows it and nothing is logged until it's opened.
import { firebase } from '@core/firebase';
import { logger } from '@core/utils';

export type PushReceiveState = 'foreground' | 'background';

export const logPushReceived = (state: PushReceiveState, msg: Record<string, unknown>): void => {
  logger.debug(`[push] received (${state})`, JSON.stringify(msg, null, 2));
};

/** Register the background/killed-state receive handler. Call ONCE at the JS entry, outside React. */
export const registerBackgroundPushHandler = (): void => {
  firebase.messaging.setBackgroundMessageHandler(async (msg) => {
    logPushReceived('background', msg);
  });
};
