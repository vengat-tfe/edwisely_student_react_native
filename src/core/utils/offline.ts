// Offline guard — the ONE place the "no internet" message + check live. The API layer
// (@core/api request) uses it automatically for every mutating call; screens use
// `ensureOnline()` for any OTHER internet action (WebView, download, a gated refresh).
import { getNetworkSnapshot } from '../hooks/useNetwork';
import { showAlert } from './alert';

/** User-facing copy for every offline block. */
export const OFFLINE_MESSAGE =
  'No internet connection. Please check your connection and try again.';

/** True only when connected AND the internet is reachable. */
export const isOnline = (): boolean => {
  const net = getNetworkSnapshot();
  return net.isConnected && net.isInternetReachable;
};

/** Show the offline alert (OK button). No throttle: every tap should get feedback, and
 *  <DialogHost/> already keeps a single dialog, so simultaneous calls show ONE popup. */
export const showOfflineAlert = (): void => {
  showAlert(OFFLINE_MESSAGE);
};

/**
 * Gate any internet action. Returns true when online; when offline it shows the alert
 * and returns false. Use before NON-mutation internet actions (opening a WebView, a
 * download, a manual refresh) — API mutations are already covered at the @core/api layer.
 *
 *   if (!ensureOnline()) return;
 *   await doInternetThing();
 */
export const ensureOnline = (): boolean => {
  if (isOnline()) return true;
  showOfflineAlert();
  return false;
};
