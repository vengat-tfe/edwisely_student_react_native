// Self-learning entry points on the existing course screens — 1:1 with the prototype:
//   SLOverviewCard  → top of the course page's Overview tab
//   SLStudyBanner   → top of the Study tab content
//   SLListRow       → footer row on each CoursesList card (informational; the card opens the course)
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import type { SLListSummary, SLSummary } from '../selflearn/engine';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';

const SmallChip = ({ label, fg, bg }: { label: string; fg: string; bg: string }): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    <Text style={[styles.chipText, { color: fg }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

export const SLOverviewCard = ({
  sl,
  tone,
  onPress,
}: {
  sl: SLSummary;
  tone: Tone;
  onPress: () => void;
}): JSX.Element => {
  const fin = sl.kind === 'complete';
  const lbl = fin ? 'Complete' : sl.onFinal ? 'Course-end' : sl.meta.label;
  const title = sl.onFinal
    ? fin
      ? 'Course complete'
      : `All ${sl.total} units cleared`
    : `Unit ${sl.unitNo} · ${sl.unit.name}`;
  return (
    <Touchable
      accessibilityLabel="Open self-learning mode"
      onPress={onPress}
      style={[styles.ovCard, { borderColor: `${tone.solid}55` }]}
    >
      <View style={styles.ovRow}>
        <View style={[styles.ovIcon, { backgroundColor: tone.solid }]}>
          <Icon.route size={19} color={inkOn(tone.solid)} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.ovKickRow}>
            <Text style={[styles.ovKick, { color: tone.ink }]}>Self-learning mode</Text>
            <SmallChip
              label={lbl}
              fg={fin ? ST.success : sl.meta.fg}
              bg={fin ? ST.successSoft : sl.meta.bg}
            />
          </View>
          <Text style={styles.ovTitle}>{title}</Text>
          <Text style={styles.ovSub}>
            {fin ? 'Everything stays open to revise.' : `Next: ${sl.what}`}
          </Text>
        </View>
        <Icon.arrowRight size={18} color={tone.solid} />
      </View>
      <View style={styles.ovSegs}>
        {sl.statuses.map((m, k) => (
          <View
            key={k}
            style={[
              styles.ovSeg,
              {
                backgroundColor:
                  m.k === 'cleared' ? ST.success : m.k === 'locked' ? T.surfaceAlt : m.bd,
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.ovFoot}>
        <Text style={styles.ovFootText}>
          {sl.cleared} of {sl.total} units cleared
        </Text>
        <Text style={styles.ovFootText}>Content, tests and catch-ups, in order</Text>
      </View>
    </Touchable>
  );
};

export const SLStudyBanner = ({
  sl,
  tone,
  onPress,
}: {
  sl: SLSummary;
  tone: Tone;
  onPress: () => void;
}): JSX.Element => (
  <Touchable
    accessibilityLabel="Learn this course on your own"
    onPress={onPress}
    style={[styles.banner, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
  >
    <Icon.route size={16} color={tone.solid} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.bannerTitle}>Learn this course on your own</Text>
      <Text style={[styles.bannerSub, { color: tone.ink }]}>
        Self-learning ·{' '}
        {sl.onFinal
          ? sl.kind === 'complete'
            ? 'course complete'
            : 'course-end assessment'
          : `Unit ${sl.unitNo} of ${sl.total} · ${sl.meta.label.toLowerCase()}`}
      </Text>
    </View>
    <Icon.chevronRight size={15} color={tone.solid} />
  </Touchable>
);

export const SLListRow = ({ sl, tone }: { sl: SLListSummary; tone: Tone }): JSX.Element => (
  <View style={styles.listRow}>
    <Icon.route size={13} color={tone.solid} />
    <Text style={styles.listText} numberOfLines={1}>
      Self-learning · {sl.where}
    </Text>
    <SmallChip label={sl.chip} fg={sl.fg} bg={sl.bg} />
  </View>
);

const styles = StyleSheet.create({
  // chip: 8.5 / mono 700 / uppercase / ls 0.3, padding 2/6, r5
  chip: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 5, flexShrink: 0 },
  chipText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // Overview card — course-page `card` (surface, r13, padding 14/15) with a 1.5 tone border
  ovCard: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  ovRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  ovIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ovKickRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  ovKick: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  ovTitle: {
    fontSize: 14.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 2,
    lineHeight: 17,
  },
  ovSub: { fontSize: 11.5, fontFamily: FONTS.sans, color: T.muted, marginTop: 2, lineHeight: 16 },
  ovSegs: { flexDirection: 'row', gap: 4, marginTop: 12 },
  ovSeg: { flex: 1, height: 6, borderRadius: 3 },
  ovFoot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  ovFootText: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft, flexShrink: 1 },
  // Study banner (padding 10/12, r12, mb 14)
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  bannerTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  bannerSub: { fontSize: 11, fontFamily: FONTS.sans, marginTop: 1 },
  // Course-list footer row (padding 9/16/11, top hairline)
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 9,
    paddingHorizontal: 16,
    paddingBottom: 11,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  listText: { flex: 1, minWidth: 0, fontSize: 11.5, fontFamily: FONTS.sans, color: T.muted },
});
