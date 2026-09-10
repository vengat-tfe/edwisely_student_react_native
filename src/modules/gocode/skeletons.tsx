// Screen-shaped skeleton loaders for the GoCode flow. Each mirrors its screen's
// real layout (same paddings, card sizes, ~row counts) so the initial fetch shows
// structure instead of a centered spinner — no layout jump when data lands.
// Convention: CONVENTIONS.md → "Loading states" → "Skeleton vs <Loader>".
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton } from '@core/components';

import { cardStyle } from './components';
import { T } from './theme';

// Skeleton blocks sit on the surface card → use the muted surface tone as the base.
const BASE = T.surfaceAlt;

// ── small shared helpers ────────────────────────────────────────────
/** A bordered surface card wrapper matching the screens' `cardStyle`. */
const Card = ({ children, style }: { children: ReactNode; style?: object }): JSX.Element => (
  <View style={[cardStyle, style]}>{children}</View>
);

/** Generic icon-left / two-text-lines / trailing-mark list row. */
const ListRow = ({ withBar }: { withBar?: boolean }): JSX.Element => (
  <Card>
    <View style={styles.rowFlex}>
      <Skeleton color={BASE} width={40} height={40} radius={11} />
      <View style={styles.rowText}>
        <Skeleton color={BASE} width="60%" height={14} />
        <Skeleton color={BASE} width="35%" height={10} style={styles.mt6} />
      </View>
      <Skeleton color={BASE} width={48} height={20} radius={999} />
    </View>
    {withBar ? (
      <Skeleton color={BASE} width="100%" height={6} radius={6} style={styles.mt12} />
    ) : null}
  </Card>
);

/** Section header: a bold label block + an eyebrow block. */
const SecHeadSk = (): JSX.Element => (
  <View style={styles.secHead}>
    <Skeleton color={BASE} width={140} height={14} />
    <Skeleton color={BASE} width={60} height={11} />
  </View>
);

// ── Home (returning layout: stats card + continue + adaptive + tracks) ─
export const GoCodeHomeSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Stats card — 4 cols + leaderboard link */}
      <Card style={styles.noPad}>
        <View style={styles.statRow}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.statCol}>
              <Skeleton color={BASE} width={16} height={16} radius={5} />
              <Skeleton color={BASE} width={34} height={16} style={styles.mt6} />
              <Skeleton color={BASE} width={28} height={8} style={styles.mt4} />
            </View>
          ))}
        </View>
        <View style={styles.leaderLink}>
          <Skeleton color={BASE} width={120} height={12} />
        </View>
      </Card>

      {/* Continue */}
      <View>
        <SecHeadSk />
        <Card style={styles.rowFlex}>
          <Skeleton color={BASE} width={44} height={44} radius={12} />
          <View style={styles.rowText}>
            <Skeleton color={BASE} width="70%" height={15} />
            <Skeleton color={BASE} width="45%" height={11} style={styles.mt6} />
          </View>
          <Skeleton color={BASE} width={72} height={32} radius={10} />
        </Card>
      </View>

      {/* Adaptive track card */}
      <View>
        <SecHeadSk />
        <Card>
          <Skeleton color={BASE} width={120} height={12} />
          <Skeleton color={BASE} width="55%" height={19} style={styles.mt8} />
          <Skeleton color={BASE} width="75%" height={12} style={styles.mt6} />
          <Skeleton color={BASE} width="100%" height={6} radius={6} style={styles.mt12} />
        </Card>
      </View>

      {/* Currently learning — 3 rows with progress bars */}
      <View>
        <SecHeadSk />
        <View style={{ gap: 10 }}>
          <ListRow withBar />
          <ListRow withBar />
          <ListRow withBar />
        </View>
      </View>

      {/* Browse all button */}
      <Skeleton color={BASE} width="100%" height={46} radius={10} />
    </ScrollView>
  );
};

// ── Explore (search + filter pills + by-difficulty rows + by-language grid) ──────
export const GoCodeExploreSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 18 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Search box */}
      <Skeleton color={BASE} width="100%" height={42} radius={11} />
      {/* Filter pills row */}
      <View style={styles.pillRow}>
        {[60, 80, 78, 80, 76].map((w, i) => (
          <Skeleton key={i} color={BASE} width={w} height={32} radius={999} />
        ))}
      </View>

      {/* By difficulty — 3 rows */}
      <View>
        <SecHeadSk />
        <View style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <View style={styles.spaceBetween}>
                <Skeleton color={BASE} width="45%" height={16} />
                <Skeleton color={BASE} width={48} height={20} radius={999} />
              </View>
              <Skeleton color={BASE} width="70%" height={12} style={styles.mt8} />
              <Skeleton color={BASE} width="100%" height={6} radius={6} style={styles.mt10} />
            </Card>
          ))}
        </View>
      </View>

      {/* By language — 2-col grid, 4 cards */}
      <View>
        <SecHeadSk />
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} style={styles.gridCard}>
              <Skeleton color={BASE} width={24} height={24} radius={6} />
              <Skeleton color={BASE} width="70%" height={14} style={styles.mt8} />
              <Skeleton color={BASE} width="50%" height={10} style={styles.mt6} />
              <Skeleton color={BASE} width="100%" height={5} radius={5} style={styles.mt8} />
            </Card>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

// ── Leaderboard (hero + segmented + podium + you card + rankings) ──────
export const LeaderboardSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero */}
      <View>
        <Skeleton color={BASE} width={90} height={11} />
        <Skeleton color={BASE} width="75%" height={24} style={styles.mt8} />
      </View>

      {/* Segmented control */}
      <Skeleton color={BASE} width="100%" height={40} radius={10} />

      {/* Podium — 3 bars of different heights */}
      <View style={styles.podium}>
        {[58, 76, 44].map((h, i) => (
          <View key={i} style={styles.podCol}>
            <Skeleton
              color={BASE}
              width={i === 1 ? 56 : 48}
              height={i === 1 ? 56 : 48}
              radius={999}
            />
            <Skeleton color={BASE} width={56} height={12} style={styles.mt8} />
            <Skeleton color={BASE} width={40} height={10} style={styles.mt4} />
            <Skeleton color={BASE} width="100%" height={h} radius={10} style={styles.mt8} />
          </View>
        ))}
      </View>

      {/* "You" card */}
      <Card style={styles.rowFlex}>
        <Skeleton color={BASE} width={48} height={28} radius={8} />
        <Skeleton color={BASE} width={34} height={34} radius={999} />
        <View style={styles.rowText}>
          <Skeleton color={BASE} width="40%" height={14} />
          <Skeleton color={BASE} width="60%" height={10} style={styles.mt4} />
        </View>
      </Card>

      {/* Rankings list */}
      <View>
        <SecHeadSk />
        <Card style={styles.noPad}>
          {Array.from({ length: 7 }).map((_, i) => (
            <View key={i} style={[styles.rankRow, i < 6 ? styles.divider : null]}>
              <Skeleton color={BASE} width={28} height={11} />
              <Skeleton color={BASE} width={30} height={30} radius={999} />
              <View style={styles.rowText}>
                <Skeleton color={BASE} width="50%" height={13} />
                <Skeleton color={BASE} width="30%" height={10} style={styles.mt4} />
              </View>
              <Skeleton color={BASE} width={22} height={12} />
            </View>
          ))}
        </Card>
      </View>
    </ScrollView>
  );
};

// ── Track detail (progress card + search + tools + pills + problems) ───
export const TrackDetailSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Progress card */}
      <Card>
        <View style={styles.spaceBetween}>
          <Skeleton color={BASE} width={110} height={11} />
          <Skeleton color={BASE} width={80} height={11} />
        </View>
        <Skeleton color={BASE} width="100%" height={6} radius={6} style={styles.mt8} />
        <View style={[styles.pillRow, styles.mt12]}>
          <Skeleton color={BASE} width={64} height={20} radius={999} />
          <Skeleton color={BASE} width={78} height={20} radius={999} />
          <Skeleton color={BASE} width={64} height={20} radius={999} />
        </View>
      </Card>

      {/* Search box */}
      <Skeleton color={BASE} width="100%" height={42} radius={11} />

      {/* Sort / Filter tools */}
      <View style={styles.toolRow}>
        <Skeleton color={BASE} width="48%" height={38} radius={10} />
        <Skeleton color={BASE} width="48%" height={38} radius={10} />
      </View>

      {/* Status pills */}
      <View style={styles.pillRow}>
        {[60, 78, 96, 78].map((w, i) => (
          <Skeleton key={i} color={BASE} width={w} height={32} radius={999} />
        ))}
      </View>

      {/* Problems list */}
      <View>
        <SecHeadSk />
        <Card style={styles.noPad}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View key={i} style={[styles.qRow, i < 5 ? styles.divider : null]}>
              <Skeleton color={BASE} width={20} height={11} />
              <View style={styles.rowText}>
                <Skeleton color={BASE} width="65%" height={15} />
                <Skeleton color={BASE} width="45%" height={11} style={styles.mt6} />
                <Skeleton color={BASE} width="55%" height={10} style={styles.mt6} />
              </View>
              <Skeleton color={BASE} width={22} height={22} radius={999} />
            </View>
          ))}
        </Card>
      </View>
    </ScrollView>
  );
};

// ── Problem detail (tags + stats + tabs + description body) ────────────
export const ProblemDetailSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Tag row */}
      <View style={styles.tagRow}>
        {[56, 70, 64, 72].map((w, i) => (
          <Skeleton key={i} color={BASE} width={w} height={22} radius={999} />
        ))}
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <Skeleton color={BASE} width={70} height={11} />
        <Skeleton color={BASE} width={60} height={11} />
      </View>

      {/* Segmented tabs */}
      <Skeleton color={BASE} width="100%" height={40} radius={10} />

      {/* Description body */}
      <View style={styles.mt16}>
        <Skeleton color={BASE} width={70} height={11} />
        <Skeleton color={BASE} width="100%" height={14} style={styles.mt8} />
        <Skeleton color={BASE} width="100%" height={14} style={styles.mt6} />
        <Skeleton color={BASE} width="85%" height={14} style={styles.mt6} />

        {/* Examples code block */}
        <Skeleton color={BASE} width={80} height={11} style={styles.mt20} />
        <Skeleton color={BASE} width="100%" height={72} radius={9} style={styles.mt8} />

        {/* Constraints */}
        <Skeleton color={BASE} width={90} height={11} style={styles.mt20} />
        <Skeleton color={BASE} width="100%" height={12} style={styles.mt6} />
        <Skeleton color={BASE} width="70%" height={12} style={styles.mt6} />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  noPad: { padding: 0, overflow: 'hidden' },
  rowFlex: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1, minWidth: 0 },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  spaceBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statRow: { flexDirection: 'row' },
  statCol: { flex: 1, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center' },
  leaderLink: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    alignItems: 'center',
    paddingVertical: 10,
  },
  pillRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: { width: '47.5%', padding: 12 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  podCol: { flex: 1, alignItems: 'center' },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  qRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  toolRow: { flexDirection: 'row', gap: 9, justifyContent: 'space-between' },
  tagRow: { flexDirection: 'row', gap: 7, alignItems: 'center', flexWrap: 'wrap' },
  statsRow: { flexDirection: 'row', gap: 14, marginTop: 10, marginBottom: 14 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt20: { marginTop: 20 },
});
