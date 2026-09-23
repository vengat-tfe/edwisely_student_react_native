// In-app notification banner seam. `showNotification` stays UI-free here; <NotificationBanner/>
// (mounted once at the app root) registers the handler and renders a pure-JS animated banner —
// IDENTICAL on iOS and Android. Used to surface FCM messages that arrive while the app is in the
// FOREGROUND (the OS only auto-displays a push in the tray when backgrounded), and reusable for
// any other in-app notice. If no host is mounted, showNotification is a harmless no-op.
export interface InAppNotification {
  title?: string;
  body?: string;
  /** Raw FCM `data` payload, carried through for a tap handler (e.g. future deep-link routing). */
  data?: Record<string, unknown>;
  /** Called when the banner is tapped (before it dismisses). */
  onPress?: () => void;
}

type NotificationHandler = (notification: InAppNotification) => void;
let notificationHandler: NotificationHandler | null = null;

export const setNotificationHandler = (handler: NotificationHandler | null): void => {
  notificationHandler = handler;
};

/** Show an in-app banner at the top of the screen. No-op until <NotificationBanner/> mounts. */
export const showNotification = (notification: InAppNotification): void => {
  notificationHandler?.(notification);
};

// Default banner-tap handler for banners that carry FCM `data` but no explicit `onPress` — the app
// layer registers push-notification routing here, so a foreground push banner tap opens the same
// screen as a tray tap. No-op until registered.
type NotificationTapHandler = (data: Record<string, unknown>) => void;
let notificationTapHandler: NotificationTapHandler | null = null;

export const setNotificationTapHandler = (handler: NotificationTapHandler | null): void => {
  notificationTapHandler = handler;
};

export const handleNotificationTap = (data: Record<string, unknown> | undefined): void => {
  if (data) notificationTapHandler?.(data);
};
