// Projects list — gradient hero + filter pills + project cards (prototype List).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Bar, GradientBg } from '../components';
import { prDerive, prFmtDate, prRelDue, prStatusMeta, STUDENT } from '../data/projects';
import { Icon } from '../Icons';
import { FONTS, ORANGE, PT, ST, T } from '../theme';
import type { Project } from '../types';

type Bucket = 'all' | 'active' | 'completed';

const bucketOf = (p: Project): 'active' | 'completed' =>
  prDerive(p) === 'closed' ? 'completed' : 'active';

const ProjectCard = ({ p, onOpen }: { p: Project; onOpen: (id: string) => void }): JSX.Element => {
  const st = prDerive(p);
  const meta = prStatusMeta(st);
  const total = p.steps.length;
  const submitted = p.steps.filter(
    (s) => s.sub?.state === 'submitted' || s.sub?.state === 'graded',
  ).length;
  const graded = p.steps.filter((s) => s.sub?.state === 'graded').length;
  const pct = total ? Math.round((submitted / total) * 100) : 0;
  // Mirror the prototype's card footer: surface the next unsubmitted step (its title
  // and its own due date), or "All steps submitted" once none remain.
  const next = p.steps.find((s) => s.sub?.state !== 'submitted' && s.sub?.state !== 'graded');
  const nextRel = next ? prRelDue(next.dueISO) : '';
  const nextOverdue = nextRel.includes('ago');
  const isGroup = p.mode.kind === 'group';

  return (
    <Touchable accessibilityLabel={p.title} onPress={() => onOpen(p.id)} style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.subjectChip}>
          <Text style={styles.subjectChipText} numberOfLines={1}>
            {p.subject}
          </Text>
        </View>
        <View style={styles.row1}>
          {isGroup ? (
            <Icon.users size={12} color={T.mutedSoft} />
          ) : (
            <Icon.user size={12} color={T.mutedSoft} />
          )}
          <Text style={styles.metaMono}>
            {isGroup ? 'Group' : 'Individual'} · {total} step{total === 1 ? '' : 's'}
          </Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: meta.s }]}>
          <Text style={[styles.statusPillText, { color: meta.c }]}>{meta.label}</Text>
        </View>
      </View>
      <Text style={styles.cardTitle} numberOfLines={2}>
        {p.title}
      </Text>
      <Text style={styles.cardDesc} numberOfLines={2}>
        {p.description?.trim() || 'No description provided.'}
      </Text>
      <View style={styles.progRow}>
        <View style={{ flex: 1 }}>
          <Bar value={pct} color={st === 'closed' ? ST.success : PT.solid} height={7} />
        </View>
        <Text style={styles.progText}>
          {submitted}/{total} submitted
        </Text>
      </View>
      <View style={styles.footRow}>
        {st === 'closed' ? (
          <View style={styles.row1}>
            <Icon.check size={13} color={ST.success} />
            <Text style={[styles.footText, { color: ST.success }]}>
              Graded · {graded}/{total} steps
            </Text>
          </View>
        ) : st === 'scheduled' ? (
          <View style={styles.row1}>
            <Icon.clock size={13} color={T.muted} />
            <Text style={[styles.footText, { color: T.muted }]}>
              Starts {prFmtDate(p.timeline.startISO)}
            </Text>
          </View>
        ) : next ? (
          <View style={[styles.row1, { flex: 1 }]}>
            <Icon.clock size={13} color={nextOverdue ? ST.danger : PT.solid} />
            <Text
              style={[styles.footText, { color: nextOverdue ? ST.danger : PT.ink, flex: 1 }]}
              numberOfLines={1}
            >
              Next: {next.title} · {nextRel}
            </Text>
          </View>
        ) : (
          <View style={[styles.row1, { flex: 1 }]}>
            <Icon.check size={13} color={T.muted} />
            <Text style={[styles.footText, { color: T.muted, flex: 1 }]} numberOfLines={1}>
              All steps submitted
            </Text>
          </View>
        )}
        <View style={[styles.row1, { marginLeft: 'auto' }]}>
          <Text style={styles.openText}>Open</Text>
          <Icon.arrowRight size={13} color={PT.solid} />
        </View>
      </View>
    </Touchable>
  );
};

export const ListView = ({
  projects,
  onOpen,
  onBack,
}: {
  projects: Project[];
  onOpen: (id: string) => void;
  onBack: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Bucket>('all');
  const [hero, setHero] = useState({ w: 0, h: 0 });

  const counts = {
    all: projects.length,
    active: projects.filter((p) => bucketOf(p) === 'active').length,
    completed: projects.filter((p) => bucketOf(p) === 'completed').length,
  };
  const shown = projects.filter((p) => filter === 'all' || bucketOf(p) === filter);
  // Hero count mirrors the Active filter — every non-closed project.
  const actionNeeded = projects.filter((p) => prDerive(p) !== 'closed').length;

  return (
    <View style={styles.screen}>
      <View
        style={[styles.heroWrap, { paddingTop: insets.top + 16 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHero((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        <GradientBg
          width={hero.w}
          height={hero.h}
          from={PT.ink}
          to={PT.solid}
          extra={ORANGE.solid}
        />
        <View style={styles.heroTop}>
          <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.heroBtn}>
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={styles.heroLogo}>
            <Icon.layers size={18} color="#fff" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroBrand}>Projects</Text>
            <Text style={styles.heroBrandSub}>
              {STUDENT.program} · {STUDENT.meta}
            </Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>
          {actionNeeded} project{actionNeeded !== 1 ? 's' : ''}{' '}
          <Text style={styles.heroItalic}>need you.</Text>
        </Text>
        <Text style={styles.heroSub}>Submit each checkpoint and track your grades.</Text>
      </View>

      <View style={styles.filterBar}>
        {(['all', 'active', 'completed'] as const).map((k) => {
          const on = filter === k;
          const label = k === 'all' ? 'All' : k === 'active' ? 'Active' : 'Completed';
          return (
            <Touchable
              key={k}
              accessibilityLabel={label}
              onPress={() => setFilter(k)}
              style={[styles.filterPill, { backgroundColor: on ? T.ink : T.chip }]}
            >
              <Text style={[styles.filterText, { color: on ? '#fff' : T.muted }]}>{label}</Text>
              <Text
                style={[styles.filterCount, { color: on ? 'rgba(255,255,255,0.85)' : T.mutedSoft }]}
              >
                {counts[k]}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 13 }}
      >
        {shown.length > 0 ? (
          shown.map((p) => <ProjectCard key={p.id} p={p} onOpen={onOpen} />)
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {filter === 'all' ? 'No projects yet' : `No ${filter} projects`}
            </Text>
            <Text style={styles.emptyBody}>
              {filter === 'all'
                ? 'Projects assigned by your faculty will appear here.'
                : 'Try a different filter to see your other projects.'}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 6 },
  emptyTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  emptyBody: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 18 },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroWrap: { paddingHorizontal: 20, paddingBottom: 22, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 15 },
  heroBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogo: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBrand: { fontFamily: FONTS.sansSemibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 },
  heroBrandSub: { fontFamily: FONTS.mono, fontSize: 10, color: 'rgba(255,255,255,0.75)' },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 27,
  },
  heroItalic: { fontFamily: FONTS.serifItalic },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 6 },
  filterBar: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surface,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  filterText: { fontFamily: FONTS.sansBold, fontSize: 12.5 },
  filterCount: { fontFamily: FONTS.mono, fontSize: 11 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 16,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 9,
    flexWrap: 'wrap',
  },
  subjectChip: {
    backgroundColor: PT.soft,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  subjectChipText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: PT.ink },
  metaMono: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  statusPill: { marginLeft: 'auto', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999 },
  statusPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  cardDesc: { fontSize: 12.5, color: T.muted, marginTop: 6, lineHeight: 19 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 13 },
  progText: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 11, flexWrap: 'wrap' },
  footText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  openText: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: PT.ink },
});
