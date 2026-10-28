// Reusable confidentiality banner for the Counselling flow (prototype ConfidentialNote).
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '../Icons';
import { T } from '../theme';

const DEFAULT_TEXT =
  'What you share with the Wellbeing Cell stays there. Your mentor, HOD and department do not see your notes, answers or session content.';

export const ConfidentialNote = ({
  children,
  style,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <View style={[styles.wrap, style]}>
    <Icon.lock size={12} color={T.mutedSoft} style={styles.icon} />
    <Text style={styles.text}>{children ?? DEFAULT_TEXT}</Text>
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  icon: { marginTop: 2 },
  text: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 17 },
});
