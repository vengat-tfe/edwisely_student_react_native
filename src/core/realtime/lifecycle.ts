// App-wide realtime lifecycle. Connect is driven by "authenticated session present +
// app foreground" — NOT the login action — so it reconnects on EVERY launch that has a
// valid session (cold-start restore, login), independent of when the user last logged in.
// Mounted once at the authenticated root (RootNavigator).
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { logger } from '@core/utils';

import { realtime } from './client';

const slog = (msg: string, ...args: unknown[]): void => logger.info(`SOCKET: ${msg}`, ...args);

// Keep the socket for a short grace after backgrounding so a quick app-switch doesn't
// drop + re-handshake. Killed apps tear the socket down with the process (nothing to do).
const BACKGROUND_GRACE_MS = 30_000;

export const useRealtimeLifecycle = (isAuthenticated: boolean): void => {
  useEffect(() => {
    if (!isAuthenticated) {
      slog('lifecycle → not authenticated, disconnecting');
      realtime.disconnect(); // logout / guest → drop the old user's socket + token
      return undefined;
    }
    slog('lifecycle → authenticated + foreground, connecting');
    realtime.connect();

    let bgTimer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = (): void => {
      if (bgTimer) {
        clearTimeout(bgTimer);
        bgTimer = null;
      }
    };
    const onAppState = (next: AppStateStatus): void => {
      if (next === 'active') {
        clearTimer();
        slog('app foregrounded → reconnect');
        realtime.connect();
      } else if (next === 'background') {
        clearTimer();
        slog(`app backgrounded → disconnect in ${BACKGROUND_GRACE_MS / 1000}s`);
        bgTimer = setTimeout(() => {
          slog('background grace elapsed → disconnect');
          realtime.disconnect();
        }, BACKGROUND_GRACE_MS);
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => {
      sub.remove();
      clearTimer();
      slog('lifecycle teardown (logout/unmount) → disconnect');
      realtime.disconnect();
    };
  }, [isAuthenticated]);
};
