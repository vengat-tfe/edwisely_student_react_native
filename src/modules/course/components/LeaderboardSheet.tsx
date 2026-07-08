// Subject leaderboard bottom sheet — the full section roster from getCourseAnalytics
// (`leaderboard.section_all_students`). Rows are real students; only the medal/points
// styling is presentational. Opened before analytics resolves → a Loader.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, serifBold, T, type Tone } from '../theme';
import type { AnLeaderboard } from '../types';
import { Avatar, GradientBg } from './atoms';

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase() || '?';

const medal = (r: number): string | null =>
  r === 1 ? '#E0A100' : r === 2 ? '#9AA0A6' : r === 3 ? '#B06A2C' : null;

export const LeaderboardSheet = ({
  name,
  leaderboard,
  tone,
  insets,
  onClose,
}: {
  /** Course name (sheet title). */
  name: string;
  /** analytics.leaderboard — undefined while the analytics query is still loading. */
  leaderboard?: AnLeaderboard;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const [w, setW] = useState(0);
  const rows = leaderboard?.section_all_students ?? [];
  const sectionSize = leaderboard?.section_size ?? rows.length;
  const youRank = leaderboard?.you_rank ?? leaderboard?.you?.rank ?? 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.head} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            <GradientBg width={w} height={68} tone={tone} hexSize={0} id="lb-grad" />
            <View style={styles.headIcon}>
              <Icon.trophy size={18} color="#fff" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headTitle} numberOfLines={1}>
                {name} leaderboard
              </Text>
              <Text style={styles.headSub}>Your section · {sectionSize} ranked</Text>
            </View>
            {youRank > 0 ? (
              <View style={styles.youPill}>
                <Text style={styles.youPillText}>You #{youRank}</Text>
              </View>
            ) : null}
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Icon.x size={15} color="#fff" />
            </Touchable>
          </View>

          {!leaderboard ? (
            <View style={styles.loading}>
              <Loader label="Loading leaderboard…" color={tone.solid} />
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.loading}>
              <Text style={styles.footerText}>No ranking yet for this section.</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={{ padding: 11, gap: 5 }}
              showsVerticalScrollIndicator={false}
            >
              {rows.map((r) => {
                const md = medal(r.rank);
                const me = r.is_you;
                return (
                  <View
                    key={r.student_id}
                    style={[
                      styles.row,
                      {
                        backgroundColor: me ? tone.soft : T.surfaceAlt,
                        borderColor: me ? `${tone.solid}55` : 'transparent',
                      },
                    ]}
                  >
                    <Text style={[styles.rank, { color: md ?? (me ? tone.ink : T.muted) }]}>
                      {r.rank}
                    </Text>
                    <Avatar initials={initialsOf(r.name)} uri={r.profile_pic} size={28} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.name,
                          { fontFamily: me ? FONTS.sansBold : FONTS.sansMedium },
                        ]}
                        numberOfLines={1}
                      >
                        {me ? `${r.name} (you)` : r.name}
                      </Text>
                      <Text style={styles.meta}>
                        {r.solved} solved · {r.streak}d streak
                      </Text>
                    </View>
                    {md ? <Icon.trophy size={13} color={md} /> : null}
                    <Text style={[styles.pts, { color: me ? tone.ink : T.muted }]}>
                      {r.points} pts
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          )}
          <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
            <Text style={styles.footerText}>
              Points come from practice, decks studied and attendance.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  flex1: { flexGrow: 0, flexShrink: 1 },
  loading: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 16,
    overflow: 'hidden',
  },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontSize: 15.5, fontFamily: FONTS.serif, color: '#fff', ...serifBold('#fff') },
  headSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.9)' },
  youPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  youPillText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: '#fff' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  rank: { width: 24, textAlign: 'center', fontFamily: FONTS.monoBold, fontSize: 13 },
  name: { fontSize: 12.5, color: T.ink },
  meta: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  pts: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  footer: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  footerText: { fontSize: 10.5, color: T.mutedSoft, textAlign: 'center' },
});
