// Shared presentational pieces for the Weekly Timetable module (1:1 prototype).
import { StyleSheet, Text, View } from 'react-native';

import { Skeleton, Touchable } from '@core/components';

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

/** First-paint placeholder mirroring the week switcher + day chips + agenda. */
export const TimetableSkeleton = (): JSX.Element => (
  <View>
    <View style={skel.controls}>
      <View style={skel.weekRow}>
        <Skeleton width={32} height={32} radius={8} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Skeleton width={150} height={14} radius={7} />
        </View>
        <Skeleton width={32} height={32} radius={8} />
      </View>
      <View style={skel.chips}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={{ flex: 1 }}>
            <Skeleton height={48} radius={11} />
          </View>
        ))}
      </View>
    </View>
    <View style={skel.agenda}>
      <Skeleton width={130} height={18} radius={6} style={{ marginBottom: 16 }} />
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} style={skel.row}>
          <View style={skel.rail}>
            <Skeleton width={46} height={12} radius={4} />
            <Skeleton width={36} height={9} radius={4} style={{ marginTop: 5 }} />
          </View>
          <Skeleton width={15} height={15} radius={8} />
          <View style={{ flex: 1 }}>
            <Skeleton height={64} radius={12} />
          </View>
        </View>
      ))}
    </View>
  </View>
);

const skel = StyleSheet.create({
  controls: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surface,
    gap: 11,
  },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', gap: 6 },
  agenda: { padding: 16 },
  row: { flexDirection: 'row', gap: 11, alignItems: 'flex-start', marginBottom: 12 },
  rail: { width: 62, alignItems: 'flex-end', paddingTop: 2 },
});
