import { forwardRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

interface InputProps extends TextInputProps {
  label?: string;
  /** Already-translated error text (translate the validator key at the call site). */
  error?: string;
  /** Renders a tappable show/hide eye (use for password fields). Forces secure entry. */
  secureToggle?: boolean;
}

export const Input = forwardRef<TextInput, InputProps>(
  ({ label, error, style, secureToggle, secureTextEntry, ...rest }, ref): JSX.Element => {
    const theme = useTheme();
    const hasError = Boolean(error);
    const [hidden, setHidden] = useState(true);
    const isSecure = secureToggle ? hidden : secureTextEntry;
    const eyeColor = theme.colors.textMuted;

    return (
      <View style={styles.container}>
        {label ? (
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>{label}</Text>
        ) : null}
        <View
          style={[
            styles.field,
            {
              backgroundColor: theme.colors.surface,
              borderColor: hasError ? theme.colors.error : theme.colors.border,
              borderRadius: theme.radii.md,
              paddingHorizontal: theme.spacing.md,
            },
          ]}
        >
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            placeholderTextColor={theme.colors.textMuted}
            secureTextEntry={isSecure}
            style={[
              styles.input,
              { color: theme.colors.text, fontSize: theme.typography.sizes.md },
              style,
            ]}
            {...rest}
          />
          {secureToggle ? (
            // Eye drawn with Views (no icon font -> always renders). Slash = hidden.
            <Touchable
              accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
              hitSlop={10}
              scale={0.9}
              onPress={() => setHidden((h) => !h)}
              style={styles.eyeWrap}
            >
              <View style={[styles.eye, { borderColor: eyeColor }]}>
                <View style={[styles.pupil, { backgroundColor: eyeColor }]} />
              </View>
              {hidden ? <View style={[styles.slash, { backgroundColor: eyeColor }]} /> : null}
            </Touchable>
          ) : null}
        </View>
        {hasError ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.error }]}>
            {error}
          </Text>
        ) : null}
      </View>
    );
  },
);

Input.displayName = 'Input';

const styles = StyleSheet.create({
  container: { width: '100%', marginBottom: 12 },
  label: { marginBottom: 6, fontSize: 13, fontWeight: '500' },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1 },
  input: { flex: 1, paddingVertical: 0 },
  error: { marginTop: 4, fontSize: 12 },
  eyeWrap: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center' },
  eye: {
    width: 22,
    height: 14,
    borderRadius: 8,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pupil: { width: 6.5, height: 6.5, borderRadius: 3.5 },
  slash: { position: 'absolute', width: 26, height: 1.6, transform: [{ rotate: '-45deg' }] },
});
