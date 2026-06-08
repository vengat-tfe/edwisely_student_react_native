/**
 * Network connectivity via NetInfo. Returns normalized online state. The global
 * offline banner (core/components/OfflineBanner) consumes this; the value is also
 * mirrored to a module-level flag so non-React code (api) can read it cheaply.
 */
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean;
}

// Cheap snapshot for imperative checks (e.g. before firing a mutation).
let currentNetwork: NetworkState = { isConnected: true, isInternetReachable: true };
export const getNetworkSnapshot = (): NetworkState => currentNetwork;

export const useNetwork = (): NetworkState => {
  const [state, setState] = useState<NetworkState>(currentNetwork);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((s) => {
      const next: NetworkState = {
        isConnected: Boolean(s.isConnected),
        isInternetReachable: s.isInternetReachable ?? Boolean(s.isConnected),
      };
      currentNetwork = next;
      setState(next);
    });
    return unsubscribe;
  }, []);

  return state;
};
