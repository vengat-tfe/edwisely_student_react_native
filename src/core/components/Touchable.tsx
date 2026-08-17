/**
 * The app-wide tappable primitive. Gives EVERY press a consistent feedback
 * effect (dim + optional background swap). Use this instead of a bare <Pressable>
 * so every interactive element (buttons, list rows, cards, icon buttons) responds
 * to touch.
 *
 * NOTE: press feedback is opacity/background only — NOT a `transform: scale`.
 * On the New Architecture, applying a transform to a view that contains a
 * react-native-svg icon throws "Cannot read property 'forEach' of null", so we
 * avoid transforms here. `scale` is accepted for API compatibility but ignored.
 */
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

interface TouchableProps {
  onPress: () => void;
  /** Fires on touch-DOWN (before onPress's release). Use for a button next to a focused
   *  TextInput (e.g. a search "clear" X): on iOS the first tap resigns the keyboard and
   *  can swallow onPress, so an onPressIn handler reliably fires on that first tap. */
  onPressIn?: () => void;
  /** Fires on a long press (hold). */
  onLongPress?: () => void;
  /** Optional — a Touchable can be a content-less tappable box (e.g. a colored chart bar
   *  that only needs onPress). Undefined children render nothing, same as a plain View. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra style applied only while pressed (e.g. a background highlight). */
  pressedStyle?: StyleProp<ViewStyle>;
  /** Accepted for API compatibility; not applied (see note above). */
  scale?: number;
  disabled?: boolean;
  hitSlop?: number;
  accessibilityLabel?: string;
}

export const Touchable = ({
  onPress,
  onPressIn,
  onLongPress,
  children,
  style,
  pressedStyle,
  disabled = false,
  hitSlop,
  accessibilityLabel,
}: TouchableProps): JSX.Element => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    disabled={disabled}
    hitSlop={hitSlop}
    onPress={onPress}
    onPressIn={onPressIn}
    onLongPress={onLongPress}
    style={({ pressed }) => [style, pressed && !disabled ? [{ opacity: 0.6 }, pressedStyle] : null]}
  >
    {children}
  </Pressable>
);
