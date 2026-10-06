// Global blocking loader. Mounted once by AppProviders (like <ToastHost/> /
// <DialogHost/>). Registers the showLoader/hideLoader seam and renders an
// absolute-fill overlay — NOT a native <Modal>, because root Modals render
// inconsistently over react-native-screens on the New Architecture (the reason the
// Modal-based <LoadingOverlay/> sometimes never appeared). Works IDENTICALLY on iOS
// and Android, and captures touches so the screen is blocked while an action runs.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { registerLoaderHandler } from '@core/utils';
import { useTheme } from '@core/theme';

// Keep it on screen at least this long once shown — a fast API otherwise flips
// visible true→false within a frame and the loader is never actually seen.
const MIN_VISIBLE_MS = 550;

export const LoaderHost = (): JSX.Element | null => {
  const theme = useTheme();
  const [state, setState] = useState<{ visible: boolean; label: string; detail?: string }>({
    visible: false,
    label: '',
  });
  const shownAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clear = (): void => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
    const unsubscribe = registerLoaderHandler((cmd) => {
      if (cmd.visible) {
        clear();
        shownAt.current = Date.now();
        setState({ visible: true, label: cmd.label ?? '', detail: cmd.detail });
      } else {
        const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt.current));
        clear();
        timer.current = setTimeout(() => {
          setState({ visible: false, label: '' });
          timer.current = null;
        }, wait);
      }
    });
    return () => {
      unsubscribe();
      clear();
    };
  }, []);

  if (!state.visible) return null;

  return (
    <View style={styles.overlay}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg },
        ]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
        {state.label ? (
          <Text
            style={[
              styles.label,
              { color: theme.colors.text, fontFamily: theme.typography.fontFamily },
            ]}
          >
            {state.label}
          </Text>
        ) : null}
        {state.detail ? (
          <Text
            style={[
              styles.detail,
              { color: theme.colors.textMuted, fontFamily: theme.typography.fontFamily },
            ]}
          >
            {state.detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Absolute-fill (paints above the app via mount order in AppProviders). No
  // `elevation` — an Android elevation layer dims unevenly over gradients/headers.
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(20,20,18,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    minWidth: 168,
    paddingHorizontal: 24,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 12,
  },
  // fontFamily comes from the theme inline (a custom font ignores fontWeight, so
  // setting weight without the family falls back to the system font).
  label: { fontSize: 13, letterSpacing: 0.2 },
  // Pulled up under the label (the card's gap is sized for spinner → label).
  detail: { fontSize: 11.5, marginTop: -8, fontVariant: ['tabular-nums'] },
});
