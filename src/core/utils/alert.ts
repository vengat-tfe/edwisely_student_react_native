import { Alert } from 'react-native';

// --- Cross-platform dialog seam -------------------------------------------
// showAlert/showConfirm stay UI-free here; <DialogHost/> (mounted once at the app
// root) registers the handler and renders a themed, app-font modal that looks and
// behaves IDENTICALLY on iOS + Android. If no host is mounted yet (early startup),
// we fall back to the native Alert so a message is never silently lost.
export type DialogRole = 'primary' | 'cancel' | 'destructive';
export interface DialogButton {
  text: string;
  role?: DialogRole;
  onPress?: () => void;
}
export interface DialogRequest {
  title: string;
  message: string;
  buttons: DialogButton[];
}
type DialogHandler = (req: DialogRequest) => void;
let dialogHandler: DialogHandler | null = null;
export const setDialogHandler = (handler: DialogHandler | null): void => {
  dialogHandler = handler;
};

const nativeStyle = (role?: DialogRole): 'default' | 'cancel' | 'destructive' =>
  role === 'cancel' ? 'cancel' : role === 'destructive' ? 'destructive' : 'default';

const present = (req: DialogRequest): void => {
  if (dialogHandler) {
    dialogHandler(req);
    return;
  }
  Alert.alert(
    req.title,
    req.message,
    req.buttons.map((b) => ({ text: b.text, onPress: b.onPress, style: nativeStyle(b.role) })),
    { cancelable: false },
  );
};

/**
 * App-wide "OK" popup. Title defaults to "Alert"; the body is shown verbatim
 * (e.g. a raw server message). Rendered by <DialogHost/> with the app font.
 */
export const showAlert = (message: string, onOk?: () => void, title = 'Alert'): void => {
  present({ title, message, buttons: [{ text: 'OK', role: 'primary', onPress: onOk }] });
};

export interface ConfirmOptions {
  message: string;
  title?: string;
  confirmText?: string;
  cancelText?: string;
  /** Render the confirm button in the danger color (e.g. logout). */
  destructive?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

/** App-wide confirmation popup (Cancel + Confirm). Rendered by <DialogHost/>. */
export const showConfirm = ({
  message,
  title = 'Confirm',
  confirmText = 'Confirm',
  cancelText = 'Close',
  destructive,
  onConfirm,
  onCancel,
}: ConfirmOptions): void => {
  present({
    title,
    message,
    buttons: [
      { text: cancelText, role: 'cancel', onPress: onCancel },
      { text: confirmText, role: destructive ? 'destructive' : 'primary', onPress: onConfirm },
    ],
  });
};

// --- Cross-platform toast seam --------------------------------------------
// `showToast` stays UI-free here; <ToastHost/> (mounted once at the app root)
// registers the handler and renders an in-app animated toast. This is a pure-JS
// Animated view — it works IDENTICALLY on iOS and Android (no ToastAndroid, which
// is Android-only). If no host is mounted, showToast is a harmless no-op.
export type ToastPosition = 'top' | 'bottom';
export interface ToastOptions {
  /**
   * Where the toast is anchored. Defaults to 'bottom' (unchanged, app-wide default).
   * Pass 'top' when the toast is fired while the keyboard is open — a bottom toast
   * renders behind the keyboard and is unreadable (see IOS_003).
   */
  position?: ToastPosition;
  /** Keep the toast on screen until `hideToast()` (or the next toast) instead of auto-hiding. */
  persistent?: boolean;
}
/** `message` null = hide the current toast. */
type ToastHandler = (message: string | null, position: ToastPosition, persistent: boolean) => void;
let toastHandler: ToastHandler | null = null;
export const setToastHandler = (handler: ToastHandler | null): void => {
  toastHandler = handler;
};

/** Lightweight, non-blocking confirmation (e.g. "OTP sent"). Works on iOS + Android. */
export const showToast = (message: string, options?: ToastOptions): void => {
  toastHandler?.(message, options?.position ?? 'bottom', options?.persistent ?? false);
};

/** Hide the toast on screen now (used to take down a `persistent` toast). */
export const hideToast = (): void => {
  toastHandler?.(null, 'bottom', false);
};

/** Seconds from now until an IST ("YYYY-MM-DD HH:mm:ss", +05:30) unlock timestamp. */
export const secondsUntilIST = (istTimestamp: string): number => {
  const iso = `${istTimestamp.replace(' ', 'T')}+05:30`;
  const unlockMs = new Date(iso).getTime();
  if (Number.isNaN(unlockMs)) return 0;
  return Math.max(0, Math.round((unlockMs - Date.now()) / 1000));
};
