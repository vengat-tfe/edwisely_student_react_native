// Reusable bottom-sheet (pure-JS Modal — identical on iOS + Android).
//
// Layout: the sheet is a maxHeight column. The body is `flexShrink:1, minHeight:0`
// so a tall list shrinks/scrolls instead of pushing the footer off-screen; the
// footer is a `flexShrink:0` sibling that is ALWAYS visible.
//
// Safe area: `useSafeAreaInsets()` returns 0 INSIDE a RN Modal (separate native
// window, outside the SafeAreaProvider). So the parent screen passes its real
// `bottomInset`; we also floor it so the footer never sits flush on the gesture bar.
//
// GC_018 — keyboard handling is MANUAL on both platforms. A native Modal is its own
// window that does NOT inherit the activity's `adjustResize`, so the OS never lifts the
// sheet for the keyboard; and a KeyboardAvoidingView inside a Modal can't lift it on
// Android either. So we track the keyboard height ourselves and push the whole sheet up
// by that much (overlay `paddingBottom`), while capping `maxHeight` so the top of the
// sheet never runs under the status bar. Event names differ: iOS emits Will* in step
// with its animation, Android only fires Did* reliably.
//
// Animation: driven by `visible` (NOT conditional rendering) so the sheet can play a real
// slide DOWN on close — matching every other sheet in the app (e.g. the projects module).
// The Animated `translateY` slides the panel up from / down to the bottom edge and the
// backdrop opacity fades; `animationType="none"` disables the Modal's own transition. The
// sheet stays mounted through the close animation and only unmounts once it finishes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T } from './theme';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const BottomSheet = ({
  visible,
  title,
  subtitle,
  onClose,
  onClosed,
  children,
  footer,
  maxHeightPct = 86,
  bottomInset,
}: {
  /** Drives the slide in/out. Keep the sheet always rendered and toggle this. */
  visible: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  /** Fires once the close animation FINISHES and the sheet is fully gone. Use this to
   *  show a JS overlay (alert/confirm) that must land on top of the dismissed native
   *  Modal — deterministic, instead of guessing with a setTimeout. */
  onClosed?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxHeightPct?: number;
  /** Pass the parent screen's insets.bottom — inside a Modal the hook reads 0. */
  bottomInset?: number;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const pad = Math.max(bottomInset ?? insets.bottom, 12);
  // Latest onClosed, read from the close-animation callback without stale-closure risk.
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  // Stay mounted through the close animation so the slide-DOWN actually plays; a
  // conditionally-rendered Modal would snap shut on unmount. Unmount once close finishes.
  const [mounted, setMounted] = useState(visible);

  // Track the on-screen keyboard height (see the file header for why this is manual).
  const [kbHeight, setKbHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKbHeight(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Slide up on open, slide down on close (bottom↔top), fading the backdrop alongside.
  useEffect(() => {
    if (visible) {
      translateY.setValue(SCREEN_HEIGHT);
      backdrop.setValue(0);
      setMounted(true);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Keyboard.dismiss();
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) {
          setMounted(false);
          // Sheet is fully gone now — safe to raise a JS overlay on top of it.
          onClosedRef.current?.();
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  const kbOpen = kbHeight > 0;
  // When the keyboard is up, push the sheet above it and cap its height to the space
  // that remains between the status bar and the keyboard; otherwise use the % cap.
  const sheetMaxHeight = kbOpen
    ? SCREEN_HEIGHT - insets.top - kbHeight - 12
    : (`${maxHeightPct}%` as const);

  const close = (): void => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    // animationType="none" — the Animated values below drive the slide + backdrop fade in
    // BOTH directions, so closing plays a real slide-down instead of a snap.
    <Modal
      transparent
      statusBarTranslucent
      visible={mounted}
      animationType="none"
      onRequestClose={close}
    >
      {/* Full-screen dim as its own animated layer so it doesn't shift with the keyboard. */}
      <Animated.View style={[styles.dim, { opacity: backdrop }]} pointerEvents="none" />
      <View style={[styles.overlay, kbOpen ? { paddingBottom: kbHeight } : null]}>
        <Touchable accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill}>
          <View />
        </Touchable>
        <Animated.View
          style={[styles.sheet, { maxHeight: sheetMaxHeight, transform: [{ translateY }] }]}
        >
          <View style={styles.handle} />
          {title ? (
            <View style={styles.head}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Touchable accessibilityLabel="Close" onPress={close} style={styles.closeBtn}>
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>
          ) : null}
          <View style={styles.body}>{children}</View>
          {footer ? (
            <View style={[styles.footer, { paddingBottom: (kbOpen ? 0 : pad) + 12 }]}>
              {footer}
            </View>
          ) : (
            // The keyboard already sits over the gesture bar, so drop the safe-area
            // spacer while it's open — otherwise it wastes a strip above the keyboard.
            <View style={{ height: kbOpen ? 8 : pad }} />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.5)' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
  },
  title: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink },
  subtitle: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 17 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Shrinkable, scroll-capable content area. A ScrollView child should use flex:1.
  body: { flexShrink: 1, minHeight: 0 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
});
