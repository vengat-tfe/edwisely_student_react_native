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

// Per-section skeleton (content-shaped, mirrors the real section) shown while THAT section's
// query is pending — so each section streams in without a layout jump or a bare spinner.
type Shape =
  | { title: number; row: { w: number; h: number; n: number } } // horizontal cards
  | { title: number; stack: { h: number; n: number } } // vertical cards/rows
  | { title: number; card: number }; // one wide card

const SECTION_SHAPE: Record<string, Shape> = {
  stats: { title: 90, row: { w: 126, h: 68, n: 3 } },
  today_timetable: { title: 70, card: 74 },
  faculty_feed: { title: 130, stack: { h: 92, n: 3 } },
  challenges: { title: 110, card: 108 },
  my_planner: { title: 90, card: 150 },
  my_courses: { title: 90, row: { w: 172, h: 150, n: 2 } },
  insights_actions: { title: 120, stack: { h: 74, n: 3 } },
  play_learn: { title: 90, stack: { h: 64, n: 3 } },
  knowledge_bytes: { title: 120, row: { w: 240, h: 150, n: 2 } },
  around_you: { title: 100, stack: { h: 72, n: 3 } },
};

export const SectionSkeleton = ({ sectionKey }: { sectionKey: string }): JSX.Element => {
  const shape = SECTION_SHAPE[sectionKey] ?? { title: 100, card: 90 };
  return (
    <View style={{ gap: 10 }}>
      <Skeleton width={shape.title} height={12} radius={4} color={block} />
      {'row' in shape ? (
        <View style={styles.row}>
          {Array.from({ length: shape.row.n }).map((_, i) => (
            <Skeleton key={i} width={shape.row.w} height={shape.row.h} radius={16} color={block} />
          ))}
        </View>
      ) : 'stack' in shape ? (
        <View style={{ gap: 9 }}>
          {Array.from({ length: shape.stack.n }).map((_, i) => (
            <Skeleton key={i} width="100%" height={shape.stack.h} radius={16} color={block} />
          ))}
        </View>
      ) : (
        <Skeleton width="100%" height={shape.card} radius={16} color={block} />
      )}
    </View>
  );
};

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
