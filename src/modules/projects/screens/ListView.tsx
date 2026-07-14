// Projects list — gradient hero + filter pills + project cards (prototype List).
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton, Touchable } from '@core/components';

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
        {/* Line 1: subject chip on the left, status chip on the right (same line). The
            subject shrinks/ellipsizes so a long name never pushes the status chip off. */}
        <View style={styles.cardMetaRow}>
          <View style={[styles.subjectChip, { flexShrink: 1 }]}>
            <Text style={styles.subjectChipText} numberOfLines={1}>
              {p.subject}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: meta.s }]}>
            <Text style={[styles.statusPillText, { color: meta.c }]}>{meta.label}</Text>
          </View>
        </View>
        {/* Line 2: project type + step count. */}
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
  refreshing = false,
  onRefresh,
}: {
  projects: Project[];
  onOpen: (id: string) => void;
  onBack: () => void;
  /** Pull-to-refresh state + handler (re-calls get_my_projects). */
  refreshing?: boolean;
  onRefresh?: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Bucket>('all');
  const [hero, setHero] = useState({ w: 0, h: 0 });

  // Newest published first. The list API returns projects in an unspecified order, so a
  // freshly-published project landed mid-list; sort by the numeric project id (an
  // auto-increment PK, so the highest id is the most recently published) descending.
  const ordered = [...projects].sort((a, b) => Number(b.id) - Number(a.id));

  const counts = {
    all: ordered.length,
    active: ordered.filter((p) => bucketOf(p) === 'active').length,
    completed: ordered.filter((p) => bucketOf(p) === 'completed').length,
  };
  const shown = ordered.filter((p) => filter === 'all' || bucketOf(p) === filter);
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
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={PT.solid}
              colors={[PT.solid]}
            />
          ) : undefined
        }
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

// First-paint / launch shimmer for the List screen — mirrors the hero + filter bar +
// project cards so the real content drops in with no layout jump (shown while the
// on-focus get_my_projects fetch is in flight; pull-to-refresh keeps the list instead).
const HERO_SKEL = 'rgba(255,255,255,0.18)';
const HERO_SKEL_SOFT = 'rgba(255,255,255,0.13)';
export const ProjectsListSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [hero, setHero] = useState({ w: 0, h: 0 });
  return (
    <View style={styles.screen}>
      <View
        style={[styles.heroWrap, { paddingTop: insets.top + 16 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHero((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        {/* Same gradient as the real hero (not a flat fill) so the violet background is
            identical between shimmer and loaded content — no colour flicker at the swap. */}
        <GradientBg
          width={hero.w}
          height={hero.h}
          from={PT.ink}
          to={PT.solid}
          extra={ORANGE.solid}
        />
        <View style={styles.heroTop}>
          <Skeleton width={38} height={38} radius={11} color={HERO_SKEL} />
          <Skeleton width={38} height={38} radius={11} color={HERO_SKEL} />
          <View style={{ flex: 1, gap: 7 }}>
            <Skeleton width="55%" height={14} radius={6} color={HERO_SKEL} />
            <Skeleton width="80%" height={10} radius={5} color={HERO_SKEL_SOFT} />
          </View>
        </View>
        <Skeleton width="70%" height={22} radius={7} color={HERO_SKEL} style={{ marginTop: 4 }} />
        <Skeleton
          width="52%"
          height={12}
          radius={6}
          color={HERO_SKEL_SOFT}
          style={{ marginTop: 8 }}
        />
      </View>

      <View style={styles.filterBar}>
        {[64, 74, 96].map((w) => (
          <Skeleton key={w} width={w} height={30} radius={999} color={T.chip} />
        ))}
      </View>

      <View style={{ padding: 16, gap: 13 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View key={i} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={styles.cardMetaRow}>
                <Skeleton width={140} height={20} radius={6} color={T.lineSoft} />
                <Skeleton width={72} height={18} radius={999} color={T.lineSoft} />
              </View>
              <Skeleton
                width={90}
                height={12}
                radius={5}
                color={T.lineSoft}
                style={{ alignSelf: 'flex-start' }}
              />
            </View>
            <Skeleton width="85%" height={18} radius={6} color={T.lineSoft} />
            <Skeleton
              width="55%"
              height={18}
              radius={6}
              color={T.lineSoft}
              style={{ marginTop: 6 }}
            />
            <Skeleton
              width="100%"
              height={12}
              radius={5}
              color={T.lineSoft}
              style={{ marginTop: 10 }}
            />
            <Skeleton
              width="72%"
              height={12}
              radius={5}
              color={T.lineSoft}
              style={{ marginTop: 6 }}
            />
            <View style={styles.progRow}>
              <View style={{ flex: 1 }}>
                <Skeleton width="100%" height={7} radius={4} color={T.lineSoft} />
              </View>
              <Skeleton width={68} height={11} radius={5} color={T.lineSoft} />
            </View>
            <Skeleton
              width="46%"
              height={12}
              radius={5}
              color={T.lineSoft}
              style={{ marginTop: 11 }}
            />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 6 },
  emptyTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  emptyBody: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 18 },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // Plum base under the SVG gradient so the hero never flashes the cream page for the
  // frame before GradientBg measures (onLayout) — kills the navbar load flicker on both
  // the shimmer and the real screen (they share this style).
  heroWrap: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    overflow: 'hidden',
    backgroundColor: PT.ink,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 15 },
  heroBtn: {
    // Same size as the layers logo tile (heroLogo) so the two header icons match.
    width: 38,
    height: 38,
    borderRadius: 11,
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
  cardTop: { gap: 8, marginBottom: 9 },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subjectChip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: PT.soft,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  subjectChipText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: PT.ink },
  metaMono: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  statusPill: { flexShrink: 0, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999 },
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
