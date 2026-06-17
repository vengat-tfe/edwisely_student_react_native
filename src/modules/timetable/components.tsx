// Shared presentational pieces for the Weekly Timetable module (1:1 prototype).
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T } from './theme';

export const PageHeader = ({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}): JSX.Element => (
  <View style={styles.pageHeader}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
      <Icon.chevronLeft size={17} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.pageSub} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  </View>
);

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink, lineHeight: 26 },
  pageSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
});
