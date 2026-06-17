// Leaderboard — getOverallLeaderboard (podium + your rank + full rankings).
// Section/Weekly scope tabs are client-only; only Global is backed by the API.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@core/components';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Avatar, Chip, Eyebrow, PageHeader, Segmented, SecHead, cardStyle } from '../components';
import { LeaderboardSkeleton } from '../skeletons';
import { Icon } from '../Icons';
import { useOverallLeaderboard } from '../hooks/useGoCode';
import { selectGoCodeState, setLeaderboardScope, type LeaderboardScope } from '../store/slice';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { GoCodeStackParamList, LeaderboardRow } from '../types';
import { formatNumber } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;

const podColor = (rank: number): string =>
  rank === 1 ? ST.warning : rank === 2 ? '#9AA0A6' : TONE2.solid;
const initials = (name: string): string => name.slice(0, 2).toUpperCase();

export const LeaderboardScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const scope = useAppSelector(selectGoCodeState).leaderboardScope;
  const { data, isLoading } = useOverallLeaderboard();

  const board = data?.leaderboard ?? [];
  const top3 = board.slice(0, 3);
  const podium = [top3[1], top3[0], top3[2]].filter(Boolean) as LeaderboardRow[];
  const me = board.find((r) => r.is_current_user === 1);

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Leaderboard"
        subtitle="Your section · this season"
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
            <Eyebrow>This season</Eyebrow>
            <Text style={styles.heroTitle}>Who’s climbing fastest.</Text>
          </View>

          <Segmented
            options={(['Global', 'Section', 'Weekly'] as LeaderboardScope[]).map((s) => ({
              id: s,
              label: s,
            }))}
            value={scope}
            onChange={(id) => dispatch(setLeaderboardScope(id as LeaderboardScope))}
          />
          {scope !== 'Global' ? (
            <View style={styles.noteBox}>
              <Icon.info size={13} color={T.muted} />
              <Text style={styles.noteText}>
                {scope} leaderboard is coming soon — showing Global rankings.
              </Text>
            </View>
          ) : null}

          {podium.length === 3 ? (
            <View style={styles.podium}>
              {podium.map((u) => {
                const h = u.rank === 1 ? 76 : u.rank === 2 ? 58 : 44;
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
                  <Text
                    style={[styles.rowRank, u.is_current_user === 1 ? styles.rowRankSelf : null]}
                  >
                    #{u.rank}
                  </Text>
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
                    <Text style={styles.rowPts}>{formatNumber(u.total_points)} PTS</Text>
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
  podRank: { fontFamily: FONTS.serif, fontSize: 18, color: '#fff' },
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
  rowRankSelf: { color: TONE.ink, fontFamily: FONTS.monoBold },
  rowNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { fontFamily: FONTS.serif, fontSize: 13.5, color: T.ink, flexShrink: 1 },
  rowPts: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  rowSolved: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.ink },
});
