// Self-learning entry points on the course page, from GET /pl/getPath?view=summary (handoff §5):
//   SLOverviewCard → top of the Overview tab (shown when has_path and parts_total > 0)
//   SLStudyBanner  → top of the Study tab content
// Copy follows the web's SelfLearningEntryCard.
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { DEFAULT_RULES, NEXT_VERB, partTitle, statusMeta } from '../selflearn/flow';
import type { SLSummary } from '../selflearn/types';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';

const SmallChip = ({ label, fg, bg }: { label: string; fg: string; bg: string }): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    <Text style={[styles.chipText, { color: fg }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

const FINAL_KINDS = ['final', 'finalreview', 'finalstuck', 'complete'];

/** Everything the two entry points show, derived once from the summary. */
export const entryOf = (sl: SLSummary) => {
  const units = sl.units ?? [];
  const N = sl.units_total ?? units.length;
  const cleared = sl.units_cleared ?? 0;
  const kind = sl.next?.kind ?? null;
  const onFinal = kind != null && FINAL_KINDS.includes(kind);
  const policy = sl.rules?.policy ?? DEFAULT_RULES.policy;
  const cur =
    units.find((u) => u.part_id === (sl.next?.part_id ?? sl.current_part_id)) ??
    units.find((u) => u.part_id === sl.current_part_id);
  const curMeta = cur
    ? statusMeta(cur.status, policy, { best: cur.best_pct, used: cur.attempts_used })
    : null;
  const hasCe = !!sl.course_end;
  const pill = sl.complete
    ? 'Complete'
    : onFinal
      ? 'Course-end assessment'
      : (curMeta?.label ?? 'Not open yet');
  const line =
    sl.complete && hasCe
      ? 'Course complete'
      : onFinal
        ? `All ${N} module${N === 1 ? '' : 's'} cleared`
        : cur
          ? `Module ${cur.unit_no} of ${N}${partTitle(cur) ? ` · ${partTitle(cur)}` : ''}`
          : `${N} modules`;
  const sub = sl.complete
    ? `All ${N} modules cleared${hasCe ? ' and the course-end assessment passed' : ''}. Everything stays open to revise.`
    : `${cleared} of ${N} modules cleared. Next: ${kind ? NEXT_VERB[kind] : 'continue the module content'}.`;
  const cta = sl.complete
    ? 'Review in self-learning'
    : sl.started
      ? 'Continue in self-learning'
      : 'Enter self-learning';
  const segs = units.map((u) => {
    const m = statusMeta(u.status, policy, { best: u.best_pct, used: u.attempts_used });
    if (['not_started', 'locked'].includes(u.status)) return T.surfaceAlt;
    if (u.status === 'in_progress') return `${m.bd}55`;
    return u.status === 'cleared' ? ST.success : m.bd;
  });
  return {
    pill,
    pillFg: sl.complete ? ST.success : (curMeta?.fg ?? T.muted),
    pillBg: sl.complete ? ST.successSoft : (curMeta?.bg ?? T.chip),
    line,
    sub,
    cta,
    segs,
    cleared,
    N,
  };
};

export const SLOverviewCard = ({
  sl,
  tone,
  onPress,
}: {
  sl: SLSummary;
  tone: Tone;
  onPress: () => void;
}): JSX.Element => {
  const e = entryOf(sl);
  return (
    <Touchable
      accessibilityLabel={e.cta}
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
            <SmallChip label={e.pill} fg={e.pillFg} bg={e.pillBg} />
          </View>
          <Text style={styles.ovTitle}>{e.line}</Text>
          <Text style={styles.ovSub}>{e.sub}</Text>
        </View>
        <Icon.arrowRight size={18} color={tone.solid} />
      </View>
      <View style={styles.ovSegs}>
        {e.segs.map((c, k) => (
          <View key={k} style={[styles.ovSeg, { backgroundColor: c }]} />
        ))}
      </View>
      <View style={styles.ovFoot}>
        <Text style={styles.ovFootText}>
          {e.cleared} of {e.N} modules cleared
        </Text>
        <Text style={[styles.ovFootText, { color: tone.ink, fontFamily: FONTS.sansSemibold }]}>
          {e.cta}
        </Text>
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
}): JSX.Element => {
  const e = entryOf(sl);
  return (
    <Touchable
      accessibilityLabel={e.cta}
      onPress={onPress}
      style={[styles.banner, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
    >
      <Icon.route size={16} color={tone.solid} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.bannerTitle}>Learn this course on your own</Text>
        <Text style={[styles.bannerSub, { color: tone.ink }]} numberOfLines={1}>
          Self-learning mode · {e.line.toLowerCase()} · {e.pill.toLowerCase()}
        </Text>
      </View>
      <Icon.chevronRight size={15} color={tone.solid} />
    </Touchable>
  );
};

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
});
