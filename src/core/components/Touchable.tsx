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
  children: ReactNode;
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
    style={({ pressed }) => [style, pressed && !disabled ? [{ opacity: 0.6 }, pressedStyle] : null]}
  >
    {children}
  </Pressable>
);
