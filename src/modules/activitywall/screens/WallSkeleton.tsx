// First-paint skeleton for the Activity Wall feed — composed from core <Skeleton>
// blocks, shaped like the FacultyActivity cards so there's no layout jump when the
// real feed arrives. Used only on the initial load; refetch uses the footer/refresh.
import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@core/components';

import { T } from '../theme';

function CardSkeleton(): JSX.Element {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Skeleton width={38} height={38} radius={11} />
        <View style={styles.flex1}>
          <Skeleton width={110} height={9} radius={4} />
          <Skeleton width="80%" height={13} radius={5} style={styles.gap8} />
        </View>
        <Skeleton width={58} height={18} radius={9} />
      </View>
      <Skeleton width="100%" height={42} radius={10} style={styles.gap10} />
      <View style={styles.metaRow}>
        <Skeleton width={64} height={18} radius={6} />
        <Skeleton width={52} height={18} radius={6} />
        <View style={styles.flex1} />
        <Skeleton width={32} height={32} radius={8} />
        <Skeleton width={72} height={32} radius={9} />
      </View>
    </View>
  );
}

export function WallSkeleton(): JSX.Element {
  return (
    <View style={styles.root}>
      {[0, 1, 2, 3, 4].map((i) => (
        <CardSkeleton key={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingTop: 14, paddingHorizontal: 16, gap: 9 },
  card: {
    borderWidth: 1,
    borderLeftWidth: 3,
    borderColor: T.line,
    borderLeftColor: T.line,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
    gap: 10,
    backgroundColor: T.surface,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  flex1: { flex: 1 },
  gap8: { marginTop: 8 },
  gap10: { marginTop: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
