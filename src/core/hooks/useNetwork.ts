/**
 * Network connectivity via NetInfo, normalized. A SINGLE module-scope subscription keeps a
 * snapshot fresh for the whole app — imperative reads via getNetworkSnapshot (the API layer)
 * and React reads via useNetwork — independent of which components are mounted.
 *
 * Two rules baked in (both were bugs before):
 *  • null (UNKNOWN) is NOT offline. Map each signal as `!== false`, so only an EXPLICIT
 *    false counts as disconnected. (Boolean(null) === false read the transient unknown
 *    state as offline.)
 *  • Trust "online" instantly; DELAY "offline". Android hands the socket between Wi-Fi and
 *    mobile during a transport switch and NetInfo blips to isConnected:false for a fraction
 *    of a second — committing that immediately caused false "No internet" alerts. A
 *    disconnected reading only commits after a debounce window; any connected reading
 *    within it cancels the flip.
 */
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean;
}

// Only an EXPLICIT false means disconnected; null (unknown) / true → connected.
const normalize = (s: NetInfoState): NetworkState => ({
  isConnected: s.isConnected !== false,
  isInternetReachable: s.isInternetReachable !== false,
});

const OFFLINE_DEBOUNCE_MS = 2000;

let currentNetwork: NetworkState = { isConnected: true, isInternetReachable: true };
let offlineTimer: ReturnType<typeof setTimeout> | null = null;
let pendingOffline: NetworkState | null = null;
const subscribers = new Set<(s: NetworkState) => void>();

const commit = (next: NetworkState): void => {
  currentNetwork = next;
  subscribers.forEach((fn) => fn(next));
};

const onNetInfo = (raw: NetInfoState): void => {
  const next = normalize(raw);
  if (next.isConnected) {
    // Online → commit now and cancel any pending offline (it was just a blip).
    if (offlineTimer) {
      clearTimeout(offlineTimer);
      offlineTimer = null;
    }
    pendingOffline = null;
    commit(next);
  } else {
    // Offline → don't flip now; wait out the debounce. A connected event cancels it.
    pendingOffline = next;
    if (!offlineTimer) {
      offlineTimer = setTimeout(() => {
        offlineTimer = null;
        if (pendingOffline) {
          commit(pendingOffline);
          pendingOffline = null;
        }
      }, OFFLINE_DEBOUNCE_MS);
    }
  }
};

// ONE subscription at module scope (not inside a hook effect), alive for the app's lifetime
// — the snapshot stays fresh even with no component mounted, so the API layer's imperative
// reads are always current.
NetInfo.addEventListener(onNetInfo);

/** Cheap synchronous snapshot for imperative checks (e.g. a pre-request gate). */
export const getNetworkSnapshot = (): NetworkState => currentNetwork;

/** React hook — subscribes to the same debounced snapshot. */
export const useNetwork = (): NetworkState => {
  const [state, setState] = useState<NetworkState>(currentNetwork);
  useEffect(() => {
    setState(currentNetwork); // catch up to any change since first render
    const fn = (s: NetworkState): void => setState(s);
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  }, []);
  return state;
};
