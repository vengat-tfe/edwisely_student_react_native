// Cross-platform toast. Mounted once by AppProviders. Registers the showToast
// seam and renders a pure-JS Animated pill at the bottom — IDENTICAL behaviour on
// iOS and Android (deliberately NOT ToastAndroid, which is Android-only).
//
// Caveat (platform-agnostic, but worth knowing): like any JS-rendered overlay it
// sits BELOW native Modals on both platforms. Toasts fired while a native Modal is
// open won't be visible over it — fire them after the modal closes.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setToastHandler } from '@core/utils';
import type { ToastPosition } from '@core/utils';

const VISIBLE_MS = 2400;

export const ToastHost = (): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{
    text: string;
    n: number;
    position: ToastPosition;
    persistent: boolean;
  } | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const counter = useRef(0);

  useEffect(() => {
    setToastHandler((message, position, persistent) => {
      if (message === null) {
        // hideToast(): fade the current one out.
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(
          ({ finished }) => {
            if (finished) setToast(null);
          },
        );
        return;
      }
      counter.current += 1;
      setToast({ text: message, n: counter.current, position, persistent });
    });
    return () => setToastHandler(null);
  }, [opacity]);

  useEffect(() => {
    if (!toast) return undefined;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    if (toast.persistent) return undefined; // stays until hideToast() or the next toast
    const id = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(
        ({ finished }) => {
          if (finished) setToast(null);
        },
      );
    }, VISIBLE_MS);
    return () => clearTimeout(id);
  }, [toast, opacity]);

  if (!toast) return null;

  // 'top' anchors above the keyboard (fired while typing — a bottom toast hides behind it);
  // 'bottom' is the app-wide default.
  const anchor =
    toast.position === 'top' ? { top: insets.top + 16 } : { bottom: insets.bottom + 28 };

  return (
    <View pointerEvents="none" style={[styles.wrap, anchor]}>
      <Animated.View style={[styles.toast, { opacity }]}>
        <Text style={styles.text} numberOfLines={2}>
          {toast.text}
        </Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  toast: {
    maxWidth: 420,
    backgroundColor: 'rgba(22,22,20,0.94)',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  text: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
    textAlign: 'center',
  },
});
