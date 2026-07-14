// Shared presentational pieces for the Logs & outcomes module.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T } from './theme';

// ── PageHeader ──────────────────────────────────────────────────────
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
  topInset = 0,
}: {
  title: ReactNode;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  topInset?: number;
}): JSX.Element => (
  <View style={[styles.pageHeader, { paddingTop: 14 + topInset }]}>
    {onBack ? (
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtnLight}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
    ) : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      {typeof title === 'string' ? <Text style={styles.pageTitle}>{title}</Text> : title}
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

const styles = StyleSheet.create({
  pageHeader: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtnLight: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    color: T.ink,
    letterSpacing: -0.4,
    lineHeight: 25,
  },
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
});
