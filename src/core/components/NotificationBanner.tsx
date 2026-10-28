// In-app notification banner. Mounted once by AppProviders. Two jobs:
//   1. Subscribes to FCM foreground messages (firebase.messaging.onMessage) — the OS only
//      auto-displays a push in the tray when the app is BACKGROUNDED, so a message that
//      arrives while the app is open would otherwise be invisible. This shows it in-app.
//   2. Registers the showNotification() seam so any code can surface an in-app banner.
//
// Pure-JS Animated overlay — IDENTICAL on iOS + Android (no native notification needed for the
// foreground case). Like the other JS overlays it sits BELOW native Modals; that's fine here.
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { firebase } from '@core/firebase';
import { logPushReceived } from '@core/push';
import { useTheme } from '@core/theme';
import {
  handleNotificationTap,
  type InAppNotification,
  isExamOnScreen,
  setNotificationHandler,
  showNotification,
} from '@core/utils';

const VISIBLE_MS = 5000; // auto-dismiss after 5s (longer than a toast — it carries real content)

// Pull a title/body out of an FCM RemoteMessage. `notification` is set for "notification"
// messages; fall back to `data.title`/`data.body` for data-only sends. Returns null for a
// silent data message (nothing to show).
const parseRemoteMessage = (msg: Record<string, unknown>): InAppNotification | null => {
  const notif = msg.notification as { title?: string; body?: string } | undefined;
  const data = msg.data as Record<string, unknown> | undefined;
  const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
  const title = notif?.title ?? str(data?.title);
  const body = notif?.body ?? str(data?.body);
  if (!title && !body) return null;
  return { title, body, data };
};

export const NotificationBanner = (): JSX.Element | null => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [banner, setBanner] = useState<(InAppNotification & { n: number }) | null>(null);
  const translateY = useRef(new Animated.Value(-160)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const counter = useRef(0);

  // Register the showNotification() seam.
  //
  // Suppressed while an exam is on screen: a banner over a live test is a distraction, it can
  // put notification CONTENT in front of a student mid-exam, and tapping it used to navigate
  // straight out of the attempt. Dropped rather than queued — a banner is a transient nudge,
  // and the tap that matters is still held by usePushNotificationRedirect and opens afterwards.
  useEffect(() => {
    setNotificationHandler((n) => {
      if (isExamOnScreen()) return;
      counter.current += 1;
      setBanner({ ...n, n: counter.current });
    });
    return () => setNotificationHandler(null);
  }, []);

  // Foreground FCM messages → banner. onMessage returns an unsubscribe.
  useEffect(() => {
    const unsub = firebase.messaging.onMessage((payload) => {
      logPushReceived('foreground', payload);
      const parsed = parseRemoteMessage(payload);
      if (parsed) showNotification(parsed);
    });
    return unsub;
  }, []);

  // Animate in on a new banner, then auto-dismiss.
  useEffect(() => {
    if (!banner) return;
    translateY.setValue(-160);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 6 }),
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
    const id = setTimeout(dismiss, VISIBLE_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banner?.n]);

  const dismiss = (): void => {
    Animated.parallel([
      Animated.timing(translateY, { toValue: -160, duration: 200, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setBanner(null);
    });
  };

  const onPress = (): void => {
    // An explicit onPress wins; otherwise a push banner routes via the app's tap handler (same
    // destination as tapping the tray notification).
    if (banner?.onPress) banner.onPress();
    else handleNotificationTap(banner?.data);
    dismiss();
  };

  if (!banner) return null;

  return (
    <Animated.View
      style={[styles.wrap, { top: insets.top + 8, opacity, transform: [{ translateY }] }]}
    >
      <Pressable
        onPress={onPress}
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <View style={[styles.accent, { backgroundColor: theme.colors.primary }]} />
        <View style={styles.content}>
          {banner.title ? (
            <Text style={[styles.title, { color: theme.colors.text }]} numberOfLines={1}>
              {banner.title}
            </Text>
          ) : null}
          {banner.body ? (
            <Text style={[styles.body, { color: theme.colors.textMuted }]} numberOfLines={2}>
              {banner.body}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 1000,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    // Subtle lift — kept light so it reads as a card, not a dim layer.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  accent: {
    width: 4,
  },
  content: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 3,
  },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
  },
});
