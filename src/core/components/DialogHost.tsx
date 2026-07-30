// Cross-platform alert/confirm dialog. Mounted once by AppProviders at the app
// root. Renders a plain absolute-fill overlay (the SAME proven pattern as
// <ToastHost/>) rather than an RN Modal — a root-level RN Modal renders
// inconsistently above react-native-screens on some screens. Works IDENTICALLY on
// iOS + Android; queues requests so rapid calls aren't lost.
import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, Platform, StyleSheet, Text, View } from 'react-native';

import { setDialogHandler, type DialogButton, type DialogRequest } from '@core/utils';
import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

export const DialogHost = (): JSX.Element | null => {
  const theme = useTheme();
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const current = queue[0] ?? null;

  useEffect(() => {
    setDialogHandler((req) => setQueue((q) => [...q, req]));
    return () => setDialogHandler(null);
  }, []);

  // Native Alert auto-closes the keyboard; do it explicitly so a dialog fired from
  // a focused input isn't covered by the keyboard.
  useEffect(() => {
    if (current) Keyboard.dismiss();
  }, [current]);

  const dismiss = (btn?: DialogButton): void => {
    setQueue((q) => q.slice(1));
    btn?.onPress?.();
  };

  // Back resolves to the cancel button if present, else the last (primary) one.
  const fallback = current
    ? (current.buttons.find((b) => b.role === 'cancel') ??
      current.buttons[current.buttons.length - 1])
    : undefined;

  // ⚠️ PLATFORM: Android hardware back closes the dialog (runs the cancel/last
  // button) instead of navigating. iOS has no hardware back → buttons only.
  useEffect(() => {
    if (!current || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss(fallback);
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  if (!current) return null;

  return (
    <View style={styles.overlay}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg },
        ]}
      >
        <Text
          style={[
            styles.title,
            { color: theme.colors.text, fontFamily: theme.typography.fontFamilySerif },
          ]}
        >
          {current.title}
        </Text>
        {current.message ? (
          <Text
            style={[
              styles.message,
              { color: theme.colors.textMuted, fontFamily: theme.typography.fontFamily },
            ]}
          >
            {current.message}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          {current.buttons.map((b, i) => {
            const destructive = b.role === 'destructive';
            const cancel = b.role === 'cancel';
            const bg = cancel
              ? theme.colors.surface
              : destructive
                ? theme.colors.error
                : theme.colors.primary;
            const fg = cancel ? theme.colors.text : '#FFFFFF';
            return (
              <Touchable
                key={i}
                accessibilityLabel={b.text}
                onPress={() => dismiss(b)}
                style={[
                  styles.btn,
                  {
                    backgroundColor: bg,
                    borderColor: cancel ? theme.colors.border : bg,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: fg, fontFamily: theme.typography.fontFamilyBold },
                  ]}
                >
                  {b.text}
                </Text>
              </Touchable>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    // Match <ToastHost/>: a plain absolute-fill overlay above the navigator via
    // paint order (later sibling). No `elevation` — an Android elevation layer over
    // react-native-screens dims unevenly (the hero stayed bright).
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 420, padding: 22 },
  title: { fontSize: 21, marginBottom: 8 },
  message: { fontSize: 14, lineHeight: 21, marginBottom: 20 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  btn: {
    minWidth: 96,
    height: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 14 },
});
