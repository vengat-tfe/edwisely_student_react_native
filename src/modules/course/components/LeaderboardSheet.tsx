// Subject leaderboard bottom sheet — transcribed from prototype.
// ⚠️ MOCK (approved 2026-07-07): there is no leaderboard API — rows are the same
// deterministic seed-derived values the web app renders. Only the student's RANK
// is real (overview stats.rank).
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, serifBold, T, type Tone } from '../theme';
import { Avatar, GradientBg } from './atoms';

const STUDENT_FIRST = 'Aarav';
const NAMES = [
  'Aisha Khan',
  'Rohan Verma',
  'Meera Nair',
  'Karthik R',
  'Sneha Pillai',
  'Arjun Das',
  'Ananya Iyer',
  'Vikram Sethi',
  'Diya Menon',
  'Farhan Ali',
  'Nisha Rao',
  'Aditya K',
  'Pooja Shah',
  'Rahul Mehta',
  'Tara Singh',
  'Imran Q',
  'Lakshmi V',
  'Sahil Gupta',
  'Neha Joshi',
  'Varun Reddy',
  'Kabir Jain',
  'Riya Bose',
  'Manish T',
  'Zoya Khan',
];
const LB_N = 24;
const medal = (r: number): string | null =>
  r === 1 ? '#E0A100' : r === 2 ? '#9AA0A6' : r === 3 ? '#B06A2C' : null;

export const LeaderboardSheet = ({
  name,
  seed,
  rank,
  you,
  tone,
  insets,
  onClose,
}: {
  /** Course name (sheet title). */
  name: string;
  /** Deterministic seed for the ⚠️ MOCK rows — subject code or name. */
  seed: string;
  /** The student's REAL rank (overview stats.rank); 0/missing → prototype default. */
  rank: number;
  /** The student's display name for the "you" row. */
  you?: string;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const lbRank = rank || 6;
  const h = seed.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const rows = Array.from({ length: LB_N }, (_, idx) => {
    const r = idx + 1;
    const me = r === lbRank;
    return {
      rank: r,
      name: me ? `${you?.trim() || STUDENT_FIRST} (you)` : NAMES[(h + r) % NAMES.length]!,
      pts: 1000 - r * 11 - (h % 9),
      me,
      solved: 60 - r + (h % 5),
      streak: Math.max(0, 14 - (r % 9)),
    };
  });
  const [w, setW] = useState(0);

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
              <Text style={styles.headSub}>Your section · {LB_N} ranked this month</Text>
            </View>
            <View style={styles.youPill}>
              <Text style={styles.youPillText}>You #{lbRank}</Text>
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Icon.x size={15} color="#fff" />
            </Touchable>
          </View>

          <ScrollView
            style={styles.flex1}
            contentContainerStyle={{ padding: 11, gap: 5 }}
            showsVerticalScrollIndicator={false}
          >
            {rows.map((r) => {
              const md = medal(r.rank);
              return (
                <View
                  key={r.rank}
                  style={[
                    styles.row,
                    {
                      backgroundColor: r.me ? tone.soft : T.surfaceAlt,
                      borderColor: r.me ? `${tone.solid}55` : 'transparent',
                    },
                  ]}
                >
                  <Text style={[styles.rank, { color: md ?? (r.me ? tone.ink : T.muted) }]}>
                    {r.rank}
                  </Text>
                  <Avatar
                    initials={r.name
                      .split(' ')
                      .map((x) => x[0])
                      .slice(0, 2)
                      .join('')}
                    size={28}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[
                        styles.name,
                        { fontFamily: r.me ? FONTS.sansBold : FONTS.sansMedium },
                      ]}
                      numberOfLines={1}
                    >
                      {r.name}
                    </Text>
                    <Text style={styles.meta}>
                      {r.solved} solved · {r.streak}d streak
                    </Text>
                  </View>
                  {md ? <Icon.trophy size={13} color={md} /> : null}
                  <Text style={[styles.pts, { color: r.me ? tone.ink : T.muted }]}>
                    {r.pts} pts
                  </Text>
                </View>
              );
            })}
          </ScrollView>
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
