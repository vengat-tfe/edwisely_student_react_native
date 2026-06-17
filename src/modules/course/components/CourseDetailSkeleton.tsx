// Screen-shaped skeleton for the Course Detail Overview tab. Shown during the
// INITIAL course-page fetch instead of a centered spinner so the layout doesn't
// jump when data lands. The hero + tab bar stay visible (rendered by the screen);
// this fills only the scrollable Overview body and mirrors its real structure:
// announcement banner, resume card, next-class card, due-soon card, a 2×2 stats
// grid and a syllabus card. Pure RN + core <Skeleton> — cross-platform.
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@core/components';

import { T } from '../theme';

// Skeleton base/highlight tuned to the module's surfaces so blocks read as muted
// placeholders on the cream background.
const BASE = T.surfaceAlt;
const HL = 'rgba(255,255,255,0.7)';

// A bordered card shell matching `styles.card` (border + 13 radius + 14/15 pads).
const SkelCard = ({ children }: { children: ReactNode }): JSX.Element => (
  <View style={styles.card}>{children}</View>
);

// One placeholder stat tile — mirrors the 2×2 "at a glance" grid cells.
const SkelStat = (): JSX.Element => (
  <View style={[styles.card, styles.statCard]}>
    <Skeleton width={15} height={15} radius={4} color={BASE} highlight={HL} />
    <Skeleton width="55%" height={18} radius={5} color={BASE} highlight={HL} style={styles.mt6} />
    <Skeleton width="70%" height={9} radius={4} color={BASE} highlight={HL} style={styles.mt6} />
  </View>
);

export const CourseDetailSkeleton = (): JSX.Element => (
  <View style={styles.screen}>
    {/* Announcement banner */}
    <View style={styles.announce}>
      <Skeleton width={30} height={30} radius={9} color={BASE} highlight={HL} />
      <View style={styles.flexCol}>
        <Skeleton width="60%" height={13} radius={5} color={BASE} highlight={HL} />
        <Skeleton
          width="92%"
          height={11}
          radius={4}
          color={BASE}
          highlight={HL}
          style={styles.mt6}
        />
        <Skeleton
          width="80%"
          height={11}
          radius={4}
          color={BASE}
          highlight={HL}
          style={styles.mt4}
        />
      </View>
    </View>

    {/* Resume card */}
    <View style={styles.resume}>
      <Skeleton width={44} height={44} radius={13} color={BASE} highlight={HL} />
      <View style={styles.flexCol}>
        <Skeleton width="45%" height={10} radius={4} color={BASE} highlight={HL} />
        <Skeleton
          width="75%"
          height={15}
          radius={5}
          color={BASE}
          highlight={HL}
          style={styles.mt6}
        />
        <Skeleton
          width="55%"
          height={11}
          radius={4}
          color={BASE}
          highlight={HL}
          style={styles.mt4}
        />
      </View>
    </View>

    {/* Next class card */}
    <SkelCard>
      <Skeleton width="50%" height={10} radius={4} color={BASE} highlight={HL} />
      <Skeleton
        width="70%"
        height={14}
        radius={5}
        color={BASE}
        highlight={HL}
        style={styles.mt10}
      />
      <Skeleton
        width="100%"
        height={7}
        radius={4}
        color={BASE}
        highlight={HL}
        style={styles.mt12}
      />
      <Skeleton
        width="100%"
        height={36}
        radius={10}
        color={BASE}
        highlight={HL}
        style={styles.mt12}
      />
    </SkelCard>

    {/* Due soon card */}
    <SkelCard>
      <Skeleton width="35%" height={10} radius={4} color={BASE} highlight={HL} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.dueRow}>
          <Skeleton width={7} height={7} radius={4} color={BASE} highlight={HL} />
          <Skeleton width="60%" height={12} radius={4} color={BASE} highlight={HL} />
          <Skeleton
            width={48}
            height={11}
            radius={4}
            color={BASE}
            highlight={HL}
            style={styles.mlAuto}
          />
        </View>
      ))}
    </SkelCard>

    {/* At-a-glance stats grid */}
    <View style={styles.grid2}>
      {[0, 1, 2, 3].map((i) => (
        <SkelStat key={i} />
      ))}
    </View>

    {/* Syllabus card */}
    <SkelCard>
      <View style={styles.row}>
        <Skeleton width={27} height={27} radius={8} color={BASE} highlight={HL} />
        <Skeleton width="40%" height={13} radius={5} color={BASE} highlight={HL} />
        <Skeleton
          width={42}
          height={11}
          radius={4}
          color={BASE}
          highlight={HL}
          style={styles.mlAuto}
        />
      </View>
      <Skeleton
        width="100%"
        height={7}
        radius={4}
        color={BASE}
        highlight={HL}
        style={styles.mt12}
      />
      <Skeleton width="50%" height={10} radius={4} color={BASE} highlight={HL} style={styles.mt6} />
    </SkelCard>
  </View>
);

const styles = StyleSheet.create({
  // Mirrors `styles.tabPad` on the screen (14 h-pad, 14 v-pad, 14 gap).
  screen: { paddingHorizontal: 14, paddingVertical: 14, paddingBottom: 30, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flexCol: { flex: 1, minWidth: 0 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mlAuto: { marginLeft: 'auto' },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  statCard: { width: '47.5%', paddingVertical: 12, paddingHorizontal: 13 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  announce: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
});
