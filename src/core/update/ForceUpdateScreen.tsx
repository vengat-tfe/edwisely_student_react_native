// Full-screen, NON-DISMISSIBLE force-update screen (both platforms). RootNavigator renders this
// INSTEAD of the whole app when a mandatory store update is live, so there is no navigator mounted and
// no back / swipe to dismiss it — the only way forward is to update.
//   • Android: it sits BEHIND Play's native IMMEDIATE flow; if the user taps Play's ✕ they land here
//     (not the app), and "Update Now" re-launches the native flow. This is what makes the update
//     truly mandatory (Play always shows a ✕ that would otherwise drop the user into the app).
//   • iOS: "Update Now" opens the App Store.
// The button action is supplied by useAppUpdate (`triggerUpdate`) so this screen is platform-agnostic.
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '@core/theme';

import brandLogo from '@brand/assets/icon.png';

interface ForceUpdateScreenProps {
  /** Launch the update — App Store (iOS) or Play's IMMEDIATE flow (Android). From useAppUpdate. */
  onUpdate: () => void;
}

export const ForceUpdateScreen = ({ onUpdate }: ForceUpdateScreenProps): JSX.Element => {
  const { colors, typography } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Image source={brandLogo} style={styles.logo} resizeMode="contain" />
      <Text style={[styles.title, { color: colors.text, fontFamily: typography.fontFamilyBold }]}>
        Update required
      </Text>
      <Text style={[styles.body, { color: colors.textMuted, fontFamily: typography.fontFamily }]}>
        A new version of the app is available. Please update to continue.
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Update Now"
        activeOpacity={0.85}
        onPress={onUpdate}
        style={[styles.btn, { backgroundColor: colors.primary }]}
      >
        <Text
          style={[
            styles.btnText,
            { color: colors.onPrimary, fontFamily: typography.fontFamilyBold },
          ]}
        >
          Update Now
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  logo: { width: 96, height: 96, marginBottom: 24 },
  title: { fontSize: 20, textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10, maxWidth: 300 },
  btn: {
    marginTop: 28,
    height: 50,
    alignSelf: 'stretch',
    maxWidth: 320,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 15 },
});
