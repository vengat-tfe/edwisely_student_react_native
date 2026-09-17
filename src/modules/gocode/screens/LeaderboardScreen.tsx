// Leaderboard — getOverallLeaderboard (podium + your rank + full rankings).
// Global only: the Section/Weekly scope tabs were removed (they were client-only
// stubs with no backing API).
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@core/components';

import { Avatar, Chip, Eyebrow, PageHeader, SecHead, cardStyle } from '../components';
import { LeaderboardSkeleton } from '../skeletons';
import { Icon } from '../Icons';
import { useOverallLeaderboard } from '../hooks/useGoCode';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { GoCodeStackParamList } from '../types';
import { formatNumber } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;

// BUG_002 — gold / silver / bronze for the top three, matching the web's 🥇🥈🥉. Shared by the
// podium tiles and the medal icons in the rankings list.
const GOLD = '#E6A93E';
const SILVER = '#B9BEC6';
const BRONZE = '#CD7F45';
const medalColor = (rank: number): string => (rank === 1 ? GOLD : rank === 2 ? SILVER : BRONZE);
const podColor = (rank: number): string => medalColor(rank);
const initials = (name: string): string => name.slice(0, 2).toUpperCase();

/** BUG_003 — flame + count, the per-user streak the web shows on every leaderboard row (an
 *  SVG flame, not the 🔥 emoji, so it renders identically on every device). */
const StreakBadge = ({ n }: { n: number }): JSX.Element => (
  <View style={styles.streak}>
    <Icon.flame size={11} color={ST.warning} />
    <Text style={styles.streakText}>{n}</Text>
  </View>
);

export const LeaderboardScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { data, isLoading } = useOverallLeaderboard();

  const board = data?.leaderboard ?? [];
  // BUG_002 — the podium reads in rank order 1 · 2 · 3 (left→right), not the classic
  // 2 · 1 · 3 staggered arrangement, matching the web's straight ranking order.
  const podium = board.slice(0, 3);
  const me = board.find((r) => r.is_current_user === 1);

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Leaderboard"
        // ISS_002 — no "This season" subtitle under the title (the app has no real season
        // scope; the section label lives in the hero eyebrow below instead).
        onBack={() => navigation.goBack()}
      />
      {isLoading ? (
        <LeaderboardSkeleton />
      ) : board.length === 0 ? (
        <EmptyState title="No rankings yet" body="Solve problems to climb the leaderboard." />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 16 }}
          showsVerticalScrollIndicator={false}
        >
          <View>
            {/* ISS_002 — "Your section", matching the web's "Your section" label. */}
            <Eyebrow>Your section</Eyebrow>
            <Text style={styles.heroTitle}>Who’s climbing fastest.</Text>
          </View>

          {podium.length === 3 ? (
            <View style={styles.podium}>
              {podium.map((u) => {
                // Tall enough to hold the medal chip + rank number; keeps the 1>2>3 staircase.
                const h = u.rank === 1 ? 86 : u.rank === 2 ? 72 : 60;
                return (
                  <View key={u.student_id} style={styles.podCol}>
                    <Avatar
                      initials={initials(u.student_name)}
                      size={u.rank === 1 ? 56 : 48}
                      color={podColor(u.rank)}
                    />
                    <Text style={styles.podName} numberOfLines={1}>
                      {u.student_name}
                    </Text>
                    <Text style={styles.podPts}>{formatNumber(u.total_points)} PTS</Text>
                    <View style={[styles.podBar, { height: h, backgroundColor: podColor(u.rank) }]}>
                      {/* BUG_002 — the gold/silver/bronze medal on each podium tile (in a white
                          chip so the same-colour medal stays visible on the colour bar), with the
                          rank number beneath it. */}
                      <View style={styles.podMedalChip}>
                        <Icon.medal size={22} color={medalColor(u.rank)} />
                      </View>
                      <Text style={styles.podRank}>#{u.rank}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {me ? (
            <View style={[cardStyle, styles.youCard]}>
              <View style={styles.youRank}>
                <Text style={styles.youRankText}>#{me.rank}</Text>
              </View>
              <Avatar initials={initials(me.student_name)} size={34} color={TONE.solid} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.youHead}>
                  <Text style={styles.youName}>You</Text>
                  <Chip bg={TONE.solid} color="#fff" mono>
                    {me.student_rollnumber}
                  </Chip>
                  {me.streak > 0 ? <StreakBadge n={me.streak} /> : null}
                </View>
                <Text style={styles.youMeta}>
                  {formatNumber(me.total_points)} PTS · {me.solved} SOLVED
                </Text>
              </View>
              <Icon.trend size={18} color={TONE.solid} />
            </View>
          ) : data?.your_rank == null ? (
            <View style={styles.noteBox}>
              <Icon.info size={13} color={T.muted} />
              <Text style={styles.noteText}>Solve a problem to join the rankings.</Text>
            </View>
          ) : null}

          <View>
            <SecHead label="Rankings" eyebrow="global · live" />
            <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
              <View style={styles.listHead}>
                <Eyebrow>Rank · user</Eyebrow>
                <Eyebrow>Solved</Eyebrow>
              </View>
              {board.map((u, i) => (
                <View
                  key={u.student_id}
                  style={[
                    styles.row,
                    i < board.length - 1 ? styles.rowDivider : null,
                    u.is_current_user === 1 ? styles.rowSelf : null,
                  ]}
                >
                  {/* BUG_002 — gold/silver/bronze medal for the top three (like the web's
                      🥇🥈🥉); plain #rank for everyone else. */}
                  {u.rank <= 3 ? (
                    <View style={styles.rowRankMedal}>
                      <Icon.medal size={22} color={medalColor(u.rank)} />
                    </View>
                  ) : (
                    <Text
                      style={[styles.rowRank, u.is_current_user === 1 ? styles.rowRankSelf : null]}
                    >
                      #{u.rank}
                    </Text>
                  )}
                  <Avatar
                    initials={initials(u.student_name)}
                    size={30}
                    color={u.is_current_user === 1 ? TONE.solid : TONE2.solid}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowNameRow}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {u.is_current_user === 1 ? 'You' : u.student_name}
                      </Text>
                      {u.is_current_user === 1 ? (
                        <Chip bg={TONE.solid} color="#fff" mono>
                          You
                        </Chip>
                      ) : null}
                    </View>
                    <View style={styles.rowPtsRow}>
                      <Text style={styles.rowPts}>{formatNumber(u.total_points)} PTS</Text>
                      {u.streak > 0 ? <StreakBadge n={u.streak} /> : null}
                    </View>
                  </View>
                  <Text style={styles.rowSolved}>{u.solved}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: T.ink,
    marginTop: 6,
    letterSpacing: -0.4,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    padding: 11,
  },
  noteText: { flex: 1, fontSize: 12, color: T.muted },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  podCol: { flex: 1, alignItems: 'center' },
  podName: { fontFamily: FONTS.serif, fontSize: 13, color: T.ink, marginTop: 6 },
  podPts: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  podBar: {
    width: '100%',
    marginTop: 8,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podMedalChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  podRank: { fontFamily: FONTS.serif, fontSize: 15, color: '#fff', marginTop: 4 },
  youCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: TONE.soft,
    borderColor: `${TONE.solid}33`,
  },
  youRank: {
    minWidth: 48,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: TONE.solid,
    alignItems: 'center',
  },
  youRankText: { fontSize: 11, fontFamily: FONTS.monoBold, color: '#fff' },
  youHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  youName: { fontFamily: FONTS.serif, fontSize: 14.5, color: T.ink },
  youMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted, marginTop: 2 },
  listHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  rowSelf: { backgroundColor: `${TONE.solid}0F` },
  rowRank: { width: 34, fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  rowRankMedal: { width: 34 },
  rowRankSelf: { color: TONE.ink, fontFamily: FONTS.monoBold },
  rowNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { fontFamily: FONTS.serif, fontSize: 13.5, color: T.ink, flexShrink: 1 },
  rowPts: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  rowPtsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 1 },
  // BUG_003 — streak flame + count (web parity).
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  streakText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: ST.warning },
  rowSolved: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.ink },
});
