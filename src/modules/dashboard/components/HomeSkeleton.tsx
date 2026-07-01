// First-paint skeleton for the Home — mirrors the real layout (hero, quick-action
// pills, KPI strip, a card, faculty rows) so there's no layout jump when data lands.
// Composes the core <Skeleton> primitive (per CONVENTIONS "Skeleton vs <Loader>").
import { ScrollView, StyleSheet, View } from 'react-native';

import { Skeleton } from '@core/components';

import { T } from '../theme';

const block = (T.surfaceAlt as string) ?? '#F4F1EB';

export const HomeSkeleton = (): JSX.Element => (
  <ScrollView
    style={{ flex: 1 }}
    contentContainerStyle={{ paddingBottom: 24 }}
    scrollEnabled={false}
  >
    {/* hero */}
    <View style={styles.hero}>
      <Skeleton
        width={120}
        height={11}
        radius={4}
        color="rgba(255,255,255,0.18)"
        highlight="rgba(255,255,255,0.34)"
      />
      <Skeleton
        width={210}
        height={26}
        radius={6}
        color="rgba(255,255,255,0.18)"
        highlight="rgba(255,255,255,0.34)"
        style={{ marginTop: 8 }}
      />
      <Skeleton
        width={150}
        height={34}
        radius={999}
        color="rgba(255,255,255,0.18)"
        highlight="rgba(255,255,255,0.34)"
        style={{ marginTop: 14 }}
      />
    </View>

    {/* quick actions */}
    <View style={styles.quickRow}>
      {[110, 120, 120].map((w, i) => (
        <Skeleton key={i} width={w} height={38} radius={999} color={block} />
      ))}
    </View>

    <View style={styles.sections}>
      {/* KPI strip */}
      <Skeleton width={90} height={11} radius={4} color={block} />
      <View style={styles.row}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={126} height={68} radius={16} color={block} />
        ))}
      </View>

      {/* a banner + an up-next card */}
      <Skeleton width="100%" height={72} radius={16} color={block} style={{ marginTop: 4 }} />
      <Skeleton width={70} height={11} radius={4} color={block} style={{ marginTop: 4 }} />
      <Skeleton width="100%" height={74} radius={16} color={block} />

      {/* faculty rows */}
      <Skeleton width={130} height={11} radius={4} color={block} style={{ marginTop: 4 }} />
      {[0, 1].map((i) => (
        <Skeleton key={i} width="100%" height={92} radius={16} color={block} />
      ))}
    </View>
  </ScrollView>
);

const styles = StyleSheet.create({
  hero: { backgroundColor: '#5A3066', paddingTop: 16, paddingHorizontal: 18, paddingBottom: 22 },
  quickRow: {
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  sections: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },
  row: { flexDirection: 'row', gap: 9 },
});
