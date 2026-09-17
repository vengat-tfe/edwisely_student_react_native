// Shared presentational pieces for the login + password-reset screens.
// Styling mirrors the prototype (Student_Mobile_Login_Flow.html) 1:1.
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  type NativeSyntheticEvent,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  type TextInputKeyPressEventData,
  type TextInputProps,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { AuthRichText } from '../RichText';
import { FONTS, HERO_GRADIENT, inkOn, ST, T, TONE } from '../theme';

/** Six points of a flat-top hexagon (prototype clipPath) inside box (bx,by,w,h). */
export const hexPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + 1.0 * w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

/**
 * Plum hero background: a 135° three-stop gradient + a decorative hexagon, drawn
 * with react-native-svg at MEASURED pixel size (percentage sizes don't resolve
 * reliably on Android). Pass the hero's measured width/height (onLayout).
 */
export const HeroBg = ({
  width,
  height,
}: {
  width: number;
  height: number;
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="0.5" stopColor={HERO_GRADIENT[1]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#hero)" />
      {/* Decorative hexagon, top-right (clipped to the hero bounds). */}
      <Polygon points={hexPoints(width - 110, -26, 130, 130)} fill="rgba(255,255,255,0.1)" />
    </Svg>
  );
};

/** Solid plum CTA. Optional trailing arrow. */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  arrow,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  arrow?: boolean;
}): JSX.Element => {
  const fg = inkOn(TONE.solid);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      scale={0.98}
      style={[styles.primaryBtn, { opacity: disabled || loading ? 0.6 : 1 }]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          <Text style={[styles.primaryLabel, { color: fg }]}>{label}</Text>
          {arrow ? <Icon.arrowRight size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

/** Label + content block (label sits above the field). */
export const Field = ({
  label,
  children,
  right,
}: {
  label: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}): JSX.Element => (
  <View>
    <View style={styles.labelRow}>
      <Text style={styles.label}>{label}</Text>
      {right}
    </View>
    {children}
  </View>
);

/** Styled text input matching the prototype `field` style. */
/**
 * Lets the login/reset screen scroll a focused field into view on EVERY focus. The
 * library's KeyboardAwareScrollView auto-scroll goes stale after a manual scroll +
 * keyboard dismiss (works only the first time), so the screen provides this callback
 * and every TextField calls it on focus. Null when no provider is mounted → no-op.
 */
type ScrollIntoView = (node: TextInput | null) => void;
const AutoScrollContext = createContext<ScrollIntoView | null>(null);
export const AutoScrollProvider = AutoScrollContext.Provider;

export const TextField = forwardRef<TextInput, React.ComponentProps<typeof TextInput>>(
  ({ style, onFocus, ...props }, ref) => {
    const scrollIntoView = useContext(AutoScrollContext);
    // Keep our OWN handle to the node (for measuring on focus) AND forward to the caller.
    const localRef = useRef<TextInput | null>(null);
    const setRef = useCallback(
      (node: TextInput | null) => {
        localRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    return (
      // Spread props FIRST, then apply style last so a caller's `style` MERGES with
      // (never clobbers) the base field style — the bg/border live in styles.input.
      <TextInput
        ref={setRef}
        placeholderTextColor={T.mutedSoft}
        {...props}
        onFocus={(e) => {
          scrollIntoView?.(localRef.current);
          onFocus?.(e);
        }}
        style={[
          styles.input,
          style,
          // ⚠️ PLATFORM: Android wipes a `secureTextEntry` field on every backspace/
          // keystroke when a CUSTOM (asset) fontFamily is set — a long-standing RN
          // Android bug. While hidden the field only shows dots, so fall back to the
          // system font to avoid it. iOS is unaffected by this.
          props.secureTextEntry && Platform.OS === 'android' ? styles.secureFix : null,
        ]}
      />
    );
  },
);
TextField.displayName = 'TextField';

/**
 * Shared props for masked password inputs.
 *
 * iOS: opts OUT of autofill (`textContentType:'none'`) to fix the bug where iOS's
 * strong-password autofill takes over a secureTextEntry field and clears its WHOLE value
 * on backspace. 'none' (not the 'oneTimeCode' hack) also stops iOS offering the reset SMS
 * code inside the password field. DO NOT change the iOS side — this is the wipe fix.
 *
 * Android: tagged as a REAL password field (`autoComplete:'password'`) instead of 'off'.
 * With 'off' (→ importantForAutofill="no") Samsung Pass still offered the saved credential
 * but filled the field with the MASKED bullets, not the real password → login failed with
 * "invalid credentials" (verified on a Galaxy M14). `textContentType` is iOS-only so it
 * doesn't affect Android, and the Android secure-font swap / value handling is unchanged.
 */
export const securePasswordProps: Partial<TextInputProps> = {
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
  // ⚠️ PLATFORM: Android = real credential field (working autofill); iOS stays opted out.
  autoComplete: Platform.OS === 'android' ? 'password' : 'off',
  textContentType: 'none',
};

/**
 * Password input. Applies `securePasswordProps` AND fixes the iOS bug where a
 * `secureTextEntry` field WIPES its whole value on the first edit after it regains focus.
 *
 * Verified via on-device logging: on refocus iOS internally treats the masked text as
 * selected but (in bridgeless RN) never emits an `onSelectionChange` for it — so there is
 * no selection event to catch. Instead the first `onChangeText` after focus arrives with
 * the ENTIRE field replaced: one Backspace comes through as `""` (not `"abc"`), and one
 * keystroke comes through as just that char. We reconstruct the user's real single edit
 * against the previous value. A well-behaved edit (appends to / pares one char from the
 * previous value) falls through untouched, so this is inert where the bug doesn't occur.
 */
export const SecureTextField = forwardRef<TextInput, React.ComponentProps<typeof TextField>>(
  ({ value, onChangeText, onFocus, ...props }, ref) => {
    const [, force] = useState(0);
    // Latest committed value, read inside handleChange without a stale closure.
    const valueRef = useRef(value ?? '');
    valueRef.current = value ?? '';
    // True from focus until the first edit — the window where iOS mis-fires (see above).
    const firstEditAfterFocus = useRef(false);

    const commit = (text: string): void => {
      // Passwords never contain whitespace — strip it everywhere (start/middle/end).
      onChangeText?.(text.replace(/\s/g, ''));
      // If the result equals the current value, the parent's setState is a no-op → no
      // re-render → the rejected/adjusted text would linger on the native field. Force a
      // render so RN reconciles the controlled value back onto it.
      force((n) => n + 1);
    };

    const handleChange = (text: string): void => {
      const prev = valueRef.current;
      if (firstEditAfterFocus.current) {
        firstEditAfterFocus.current = false;
        const paredOneFromEnd = prev.length > 0 && text === prev.slice(0, -1);
        const appended = text.startsWith(prev);
        if (!paredOneFromEnd && !appended) {
          // iOS replaced the whole (internally-selected) value on this first edit.
          // Rebuild the intended single edit: "" = a Backspace → drop one char; anything
          // else = a keystroke → append it to what was already there.
          commit(text === '' ? prev.slice(0, -1) : prev + text);
          return;
        }
      }
      commit(text);
    };

    return (
      <TextField
        ref={ref}
        value={value}
        {...securePasswordProps}
        {...props}
        onFocus={(e) => {
          firstEditAfterFocus.current = true;
          onFocus?.(e);
        }}
        onChangeText={handleChange}
      />
    );
  },
);
SecureTextField.displayName = 'SecureTextField';

/**
 * Non-secure TextField that runs every keystroke through `transform` (e.g. strip
 * whitespace, uppercase, digits-only) and forces a re-render so a rejected
 * character can't linger on the native field when the transformed value is
 * unchanged (the controlled-input no-op-setState gotcha).
 */
export const FilteredField = forwardRef<
  TextInput,
  React.ComponentProps<typeof TextField> & { transform: (text: string) => string }
>(({ value, onChangeText, transform, ...props }, ref) => {
  const [, force] = useState(0);
  return (
    <TextField
      ref={ref}
      value={value}
      {...props}
      onChangeText={(t) => {
        onChangeText?.(transform(t));
        force((n) => n + 1);
      }}
    />
  );
});
FilteredField.displayName = 'FilteredField';

/** A 6-cell OTP entry row with auto-advance, backspace-to-previous, and PASTE
 *  (pasting/autofilling the full code distributes it across all cells). */
export const OtpRow = ({
  value,
  onChange,
  refs,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  refs: React.MutableRefObject<(TextInput | null)[]>;
}): JSX.Element => {
  const scrollIntoView = useContext(AutoScrollContext);
  const setDigit = (i: number, text: string): void => {
    const digits = text.replace(/\D/g, '');
    const last = value.length - 1;

    // A GENUINE paste / SMS autofill of the code arrives as 3+ digits at once → fill the
    // boxes left-to-right. NOTE: 2 chars is NOT a paste — it's a stale native buffer that
    // delivers "<old><new>" after a delete (or an overwrite of a filled box). Treating 2
    // chars as a paste spilled the stale digit into the next box — the reported "delete then
    // retype" glitch. Handle 1–2 chars below by keeping only the NEWEST digit.
    if (digits.length >= 3) {
      onChange(value.map((_, k) => digits[k] ?? ''));
      refs.current[Math.min(last, digits.length - 1)]?.focus();
      return;
    }

    // One box changes: take the LAST (newest) digit as this box's value — robust to a stale
    // native buffer ("<old><new>") and to overwriting a filled box. '' clears it (backspace),
    // a digit fills it + advances.
    const d = digits.slice(-1);
    const next = [...value];
    next[i] = d;
    onChange(next);
    if (d && i < last) refs.current[i + 1]?.focus();
  };
  const onKey = (i: number, e: NativeSyntheticEvent<TextInputKeyPressEventData>): void => {
    // Backspace on an EMPTY box clears the previous box and moves to it (one press
    // removes the last digit, ready to retype). On a filled box, onChangeText clears
    // it in place instead.
    if (e.nativeEvent.key === 'Backspace' && !value[i] && i > 0) {
      const next = [...value];
      next[i - 1] = '';
      onChange(next);
      refs.current[i - 1]?.focus();
    }
  };
  return (
    <View style={styles.otpRow}>
      {value.map((d, i) => (
        <TextInput
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          onChangeText={(v) => setDigit(i, v)}
          onKeyPress={(e) => onKey(i, e)}
          // Report focus so the screen keeps the OTP boxes above the keyboard.
          onFocus={() => scrollIntoView?.(refs.current[i] ?? null)}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          // Wider than 1 so a pasted/autofilled full code reaches onChangeText; the
          // controlled `value` keeps each cell showing a single digit.
          maxLength={6}
          style={[styles.otpCell, { borderColor: d ? TONE.solid : T.line }]}
        />
      ))}
    </View>
  );
};

/** Inline status row (danger / success / info). `message` is the server text and may
 *  contain HTML — rendered via AuthRichText (plain string → plain <Text> fast path). */
export const AlertRow = ({
  kind,
  message,
}: {
  kind: 'danger' | 'success';
  message: string;
}): JSX.Element => {
  const danger = kind === 'danger';
  return (
    <View
      style={[
        styles.alert,
        {
          backgroundColor: danger ? '#FBE7E2' : ST.successSoft,
          borderColor: danger ? '#D83A2A33' : '#1A946244',
        },
      ]}
    >
      {danger ? (
        <Icon.bell size={14} color={ST.danger} />
      ) : (
        <Icon.check size={14} color={ST.success} />
      )}
      <AuthRichText html={message} color={danger ? ST.danger : T.ink} style={styles.alertText} />
    </View>
  );
};

/**
 * Inline danger banner that does a ONE-SHOT shake + red flash whenever `nonce`
 * changes — used to re-announce a repeat error/lock, even when the message text is
 * identical. The FIRST appearance never shakes. Styling is 1:1 with the prototype:
 *   - kind="lock"  → shield icon, dark ink text, stronger danger tint (lock timer)
 *   - kind="error" → bell icon, red text, lighter danger tint (any error message)
 * useNativeDriver:false because the backgroundColor flash is JS-driven (and a
 * single node can carry two non-native Animated.Values).
 */
export const ShakeBanner = ({
  nonce,
  kind,
  message,
}: {
  nonce: number;
  kind: 'lock' | 'error';
  /** Server text, possibly with an inline timer / HTML — rendered via AuthRichText. */
  message: string;
}): JSX.Element => {
  const tx = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    // A banner shows plainly when it first arrives; only a repeat (nonce bump) shakes.
    if (first.current) {
      first.current = false;
      return;
    }
    tx.setValue(0);
    flash.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(tx, { toValue: 6, duration: 50, useNativeDriver: false }),
        Animated.timing(tx, { toValue: -6, duration: 50, useNativeDriver: false }),
        Animated.timing(tx, { toValue: 6, duration: 50, useNativeDriver: false }),
        Animated.timing(tx, { toValue: 0, duration: 50, useNativeDriver: false }),
      ]),
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 110, useNativeDriver: false }),
        Animated.timing(flash, { toValue: 0, duration: 480, useNativeDriver: false }),
      ]),
    ]).start();
  }, [nonce, tx, flash]);

  const lock = kind === 'lock';
  // Prototype tints: lock #D83A2A12 / border #D83A2A44; error #D83A2A10 / border
  // #D83A2A33. Both flash up to the deeper red, then settle back to rest.
  const backgroundColor = flash.interpolate({
    inputRange: [0, 1],
    outputRange: [lock ? '#D83A2A12' : '#D83A2A10', '#EBA99C'],
  });

  return (
    <Animated.View
      style={[
        styles.alert,
        {
          backgroundColor,
          borderColor: lock ? '#D83A2A44' : '#D83A2A33',
          alignItems: lock ? 'center' : 'flex-start',
          paddingVertical: lock ? 11 : 10,
          transform: [{ translateX: tx }],
        },
      ]}
    >
      {lock ? (
        <Icon.shield size={15} color={ST.danger} />
      ) : (
        <Icon.bell size={14} color={ST.danger} style={{ marginTop: 1 }} />
      )}
      <AuthRichText html={message} color={lock ? T.ink : ST.danger} style={styles.alertText} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  primaryBtn: {
    height: 46,
    borderRadius: 11,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 6,
  },
  label: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.muted },
  input: {
    width: '100%',
    height: 46,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 11,
    paddingHorizontal: 14,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: T.ink,
    backgroundColor: T.surface,
  },
  // ⚠️ PLATFORM: Android — a custom asset fontFamily on a `secureTextEntry` field triggers
  // the long-standing RN bug where every backspace clears the WHOLE value, so we fall back
  // to the system font ('sans-serif') here. Applied ONLY while hidden (field shows dots), so
  // there's no visible difference from the Inter username field. Do NOT set this back to an
  // asset font (e.g. FONTS.sans) — that reintroduces the backspace-clears-everything bug.
  secureFix: { fontFamily: 'sans-serif' },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between' },
  otpCell: {
    width: 46,
    height: 52,
    textAlign: 'center',
    fontSize: 20,
    fontFamily: FONTS.monoBold,
    fontWeight: '700',
    borderWidth: 1.5,
    borderRadius: 11,
    color: T.ink,
    backgroundColor: T.surface,
  },
  alert: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  alertText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18 },
});
