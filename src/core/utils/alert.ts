import { Alert } from 'react-native';

/**
 * App-wide "OK" popup. Title defaults to "Alert"; the body is shown verbatim
 * (e.g. a raw server message). Centralized here so the whole app can later swap
 * the native Alert for a themed in-app modal in ONE place.
 */
export const showAlert = (message: string, onOk?: () => void, title = 'Alert'): void => {
  Alert.alert(title, message, [{ text: 'OK', onPress: onOk }], { cancelable: false });
};

// --- Cross-platform toast seam --------------------------------------------
// `showToast` stays UI-free here; <ToastHost/> (mounted once at the app root)
// registers the handler and renders an in-app animated toast. This is a pure-JS
// Animated view — it works IDENTICALLY on iOS and Android (no ToastAndroid, which
// is Android-only). If no host is mounted, showToast is a harmless no-op.
type ToastHandler = (message: string) => void;
let toastHandler: ToastHandler | null = null;
export const setToastHandler = (handler: ToastHandler | null): void => {
  toastHandler = handler;
};

/** Lightweight, non-blocking confirmation (e.g. "OTP sent"). Works on iOS + Android. */
export const showToast = (message: string): void => {
  toastHandler?.(message);
};

/** Seconds from now until an IST ("YYYY-MM-DD HH:mm:ss", +05:30) unlock timestamp. */
export const secondsUntilIST = (istTimestamp: string): number => {
  const iso = `${istTimestamp.replace(' ', 'T')}+05:30`;
  const unlockMs = new Date(iso).getTime();
  if (Number.isNaN(unlockMs)) return 0;
  return Math.max(0, Math.round((unlockMs - Date.now()) / 1000));
};
