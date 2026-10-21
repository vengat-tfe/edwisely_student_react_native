// Push-notification TAP → open the activity. Called once by RootNavigator. Covers all three states,
// IDENTICAL on iOS + Android (RNFB's APIs are cross-platform):
//   • killed      → firebase.messaging.getInitialNotification() (the tap that launched the app)
//   • background  → firebase.messaging.onNotificationOpenedApp()
//   • foreground  → tap on the in-app <NotificationBanner/> (setNotificationTapHandler)
//
// The tapped payload is held as PENDING and only opened once the session is restored, the
// navigator is ready AND the user is logged in with a stored access token. Logged out → nothing to
// do here: the RootNavigator already shows only the auth stack (login); the pending tap survives
// and opens right after a successful login. Logged in but no token → treat as logged out.
//
// Stacking: the target is pushed on top of the CURRENT stack with the Activity Wall beneath it, so
// Back → wall → wherever the user was (dashboard on a cold start). Nothing underneath is dropped,
// so an in-progress flow isn't lost.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { CommonActions, type PartialState, type NavigationState } from '@react-navigation/native';

import { firebase } from '@core/firebase';
import { tokenStorage } from '@core/storage';
import {
  isExamOnScreen,
  logger,
  setNotificationTapHandler,
  subscribeExamPresence,
} from '@core/utils';
import { ACTIVITY_WALL_ROUTE, pushDataOf, resolvePushTarget } from '@modules/activitywall';
import { authLoggedOut } from '@modules/auth';
import { useAppDispatch } from '@store';

import { navigationRef } from './navigationRef';

type PushData = Record<string, unknown>;

export const usePushNotificationRedirect = (isAuthed: boolean, navReady: boolean): void => {
  const dispatch = useAppDispatch();
  const [pending, setPending] = useState<PushData | null>(null);

  // Only activity pushes (a resolvable feature_id) are kept; others just open the app.
  const capture = useCallback((msg: Record<string, unknown> | null | undefined) => {
    if (!msg) return;
    const data = pushDataOf(msg);
    const target = resolvePushTarget(data);
    if (data && target) setPending(data);
  }, []);

  // Wire the three tap sources once.
  useEffect(() => {
    let alive = true;
    void firebase.messaging.getInitialNotification().then((msg) => {
      if (alive) capture(msg);
    });
    const unsub = firebase.messaging.onNotificationOpenedApp(capture);
    setNotificationTapHandler(capture);
    return () => {
      alive = false;
      unsub();
      setNotificationTapHandler(null);
    };
  }, [capture]);

  // HOLD everything while an exam is on screen. A notification tap used to navigate straight out
  // of a live exam, and because a selection only reaches the server when the student LEAVES a
  // question, whatever they had picked was lost — and the resumed attempt came back with the
  // full duration instead of the remaining one (reported from QA). It is deferred, NOT dropped:
  // `pending` survives and opens the moment the exam screen goes away.
  const examOnScreen = useSyncExternalStore(subscribeExamPresence, isExamOnScreen);

  // Open the pending tap as soon as it's safe to.
  useEffect(() => {
    if (!pending || !isAuthed || !navReady || examOnScreen) return;
    let cancelled = false;
    void (async () => {
      const token = (await tokenStorage.getTokens())?.accessToken;
      if (cancelled) return;
      if (!token) {
        // No usable session → login. Keep `pending` so it opens after the user signs in.
        dispatch(authLoggedOut());
        return;
      }
      const data = pending;
      setPending(null);
      // Defer a frame: right after login the root navigator is still swapping auth → protected
      // screens, so its routeNames may not include the target yet.
      requestAnimationFrame(() => {
        try {
          openTarget(data);
        } catch (e) {
          logger.error(e, { scope: 'usePushNotificationRedirect' });
        }
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [pending, isAuthed, navReady, examOnScreen, dispatch]);
};

const openTarget = (data: PushData): void => {
  const target = resolvePushTarget(data);
  if (!target || !navigationRef.isReady()) return;
  const state = navigationRef.getRootState();
  if (!state) return;
  const has = (name: string): boolean => state.routeNames.includes(name);

  // Module disabled for this brand → fall back to the wall; wall disabled too → just stay (app open).
  const dest = has(target.route) ? target : { route: ACTIVITY_WALL_ROUTE };
  if (!has(dest.route)) return;

  const top = state.routes[state.index];
  const add: { name: string; params?: object }[] = [];
  // Wall beneath the activity (Back → wall), unless the user is already on the wall.
  if (dest.route !== ACTIVITY_WALL_ROUTE && has(ACTIVITY_WALL_ROUTE)) {
    if (top?.name !== ACTIVITY_WALL_ROUTE) add.push({ name: ACTIVITY_WALL_ROUTE });
  }
  if (dest.route === ACTIVITY_WALL_ROUTE && top?.name === ACTIVITY_WALL_ROUTE) {
    // Already on the wall → just hand it the new focus (navigate to the focused route = setParams).
    if ('params' in dest && dest.params) {
      (navigationRef.navigate as (n: string, p?: object) => void)(dest.route, dest.params);
    }
    return;
  }
  add.push({ name: dest.route, params: 'params' in dest ? dest.params : undefined });

  // PARTIAL state: existing routes keep their keys + nested state (nothing underneath is reset);
  // the new keyless routes get fresh keys when the navigator rehydrates it.
  const routes = [...state.routes, ...add];
  navigationRef.dispatch(
    CommonActions.reset({ index: routes.length - 1, routes } as PartialState<NavigationState>),
  );
};
