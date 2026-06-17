// Body-only skeleton for ProfileScreen's INITIAL load — the content CARDS only.
// The screen keeps its REAL hero chrome (back, title, Résumé/Edit) and the
// session-known identity (name + roll) visible, and renders the real tab bar; only
// the data-dependent body cards (and a couple of hero placeholders) are skeletoned.
// Per CONVENTIONS → "Loading states" → "Skeleton vs <Loader>". Pure RN + core
// <Skeleton>; cross-platform.
import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@core/components';

import { T } from '../theme';

const BODY_BLOCK = T.surfaceAlt;

// One body card: header row (icon + title) then `rows` label/value lines.
const SkelCard = ({ rows = 4 }: { rows?: number }): JSX.Element => (
  <View style={styles.card}>
    <View style={styles.cardHead}>
      <Skeleton width={28} height={28} radius={8} color={BODY_BLOCK} />
      <Skeleton width={120} height={13} color={BODY_BLOCK} />
    </View>
    {Array.from({ length: rows }).map((_, i) => (
      <View key={i} style={styles.row}>
        <Skeleton width={84} height={11} color={BODY_BLOCK} />
        <Skeleton width={i % 2 === 0 ? 130 : 96} height={11} color={BODY_BLOCK} />
      </View>
    ))}
  </View>
);

/** The Basic-tab body cards (Identity / Personal / Contact), shown while the
 *  profile fetch is in flight. Wrap in the screen's own ScrollView. */
export const ProfileBodySkeleton = (): JSX.Element => (
  <View style={styles.wrap}>
    <SkelCard rows={6} />
    <SkelCard rows={4} />
    <SkelCard rows={3} />
  </View>
);

const styles = StyleSheet.create({
  wrap: { gap: 13 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 11 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
});
