// First-paint skeleton for the courses list — mirrors the real card layout
// (gradient header block + footer row) so content lands without a layout jump.
import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@core/components';

import { T } from '../theme';

const CardShell = (): JSX.Element => (
  <View style={styles.card}>
    <View style={styles.head}>
      <Skeleton width={46} height={46} radius={13} color="rgba(255,255,255,0.25)" />
      <View style={styles.headText}>
        <Skeleton width={90} height={9} radius={4} color="rgba(255,255,255,0.25)" />
        <Skeleton width="80%" height={15} radius={5} color="rgba(255,255,255,0.3)" />
      </View>
      <Skeleton width={44} height={44} radius={22} color="rgba(255,255,255,0.25)" />
    </View>
    <View style={styles.foot}>
      <Skeleton width={120} height={12} radius={5} />
      <Skeleton width={110} height={24} radius={7} />
    </View>
  </View>
);

export const CoursesListSkeleton = (): JSX.Element => (
  <View style={styles.wrap}>
    <CardShell />
    <CardShell />
    <CardShell />
  </View>
);

const styles = StyleSheet.create({
  wrap: { padding: 16, gap: 14 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 15,
    paddingHorizontal: 16,
    backgroundColor: T.surfaceAlt,
  },
  headText: { flex: 1, gap: 7 },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
});
