// Keeps the focused input above the keyboard on iOS + Android — the reusable piece
// behind every auth screen's keyboard handling.
//
// Why this exists: the app uses `react-native-keyboard-controller`, whose
// `KeyboardAwareScrollView` scrolls the focused field up on FIRST focus, but drops it on
// a RE-focus. The gotcha is that dismissing the keyboard does NOT blur the field — the
// field stays focused and the keypad just hides — so `onFocus` never re-fires on re-tap,
// and the library's scroll goes stale. So we react to the KEYBOARD SHOWING (fires every
// time) and scroll the focused field up ONLY if it's still hidden behind the keyboard
// (a no-op when the library already handled it → no double-scroll / jank).
//
// Usage on a screen:
//   const { scrollRef, contentRef, onFieldFocus } = useKeyboardAwareScroll();
//   <KeyboardAwareScrollView ref={scrollRef}>
//     <AutoScrollProvider value={onFieldFocus}>
//       <View ref={contentRef}>…</View>
//     </AutoScrollProvider>
//   </KeyboardAwareScrollView>
// Every input that calls the `AutoScrollProvider` callback on focus (TextField / OtpRow)
// is then kept visible automatically.
import { useCallback, useEffect, useRef } from 'react';
import { Dimensions, type TextInput, View } from 'react-native';
import {
  type KeyboardAwareScrollViewRef,
  KeyboardController,
  KeyboardEvents,
} from 'react-native-keyboard-controller';

interface KeyboardAwareScroll {
  /** Attach to the `<KeyboardAwareScrollView ref={…}>`. */
  scrollRef: React.RefObject<KeyboardAwareScrollViewRef | null>;
  /** Attach to a `<View ref={…}>` that wraps ALL scroll content (used to measure). */
  contentRef: React.RefObject<View | null>;
  /** Pass to `<AutoScrollProvider value={…}>`; inputs report focus through it. */
  onFieldFocus: (node: TextInput | null) => void;
}

export const useKeyboardAwareScroll = (): KeyboardAwareScroll => {
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const contentRef = useRef<View>(null);
  const focusedRef = useRef<TextInput | null>(null);

  const scrollIfHidden = useCallback((node: TextInput | null, kbHeight: number): void => {
    const content = contentRef.current;
    if (!node || !content || kbHeight <= 0) return;
    node.measureInWindow((_x, wy, _w, wh) => {
      const keyboardTop = Dimensions.get('window').height - kbHeight;
      if (wy + wh <= keyboardTop - 8) return; // already clear of the keyboard → no-op
      node.measureLayout(
        content,
        (_lx, ly, _lw, lh) => {
          // Land the field ~90px above the keyboard.
          scrollRef.current?.scrollTo({
            y: Math.max(0, ly + lh - keyboardTop + 90),
            animated: true,
          });
        },
        () => undefined,
      );
    });
  }, []);

  const onFieldFocus = useCallback(
    (node: TextInput | null): void => {
      focusedRef.current = node;
      // Switching fields while the keyboard is already up won't fire a keyboard event, so
      // scroll right away in that case.
      if (KeyboardController.isVisible()) {
        scrollIfHidden(node, KeyboardController.state().height);
      }
    },
    [scrollIfHidden],
  );

  // Fires on EVERY keyboard appearance — first focus AND re-focus (covers the dismiss-
  // without-blur case the library misses).
  useEffect(() => {
    const sub = KeyboardEvents.addListener('keyboardDidShow', (e) => {
      scrollIfHidden(focusedRef.current, e.height);
    });
    return () => sub.remove();
  }, [scrollIfHidden]);

  return { scrollRef, contentRef, onFieldFocus };
};
