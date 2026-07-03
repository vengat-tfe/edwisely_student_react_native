// Activity Wall — "From your faculty". Fully server-driven: All/To-do/Graded tabs map
// to the API `phase`, paging is `useInfiniteQuery` (footer spinner), search/course/
// type go as params. Semester = getProfile.semester_id (dropdown 1…current); course
// chips + counts come from getActivityWall `counts` (unfiltered facets query); Type
// options come from getFeaturesList.
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';

import { FacultyActivity, PageHeader, WallDropdown } from '../components';
import { Icon } from '../Icons';
import {
  fetchActivityWall,
  fetchFeatures,
  markSeenResults,
  type FeatureOpt,
  type SubjectCount,
} from '../services/activityWallApi';
import type { FacultyItem, WallTab } from '../types';
import { FONTS, inkOn, PRIMARY, T } from '../theme';
import { WallSkeleton } from './WallSkeleton';

const PAGE_SIZE = 20;
const ALL_TYPES = 'All types';
const TABS: { k: WallTab; label: string; phase: 'all' | 'to_do' | 'graded' }[] = [
  { k: 'all', label: 'All', phase: 'all' },
  { k: 'todo', label: 'To do', phase: 'to_do' },
  { k: 'done', label: 'Graded', phase: 'graded' },
];

export function WallScreen(): JSX.Element {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  // Course filter: 'all' · 'misc' (college-wide) · a college_subject_mapping_id.
  const [courseSel, setCourseSel] = useState<'all' | 'misc' | number>('all');
  // Type filter: 'all' · a feature_id.
  const [typeSel, setTypeSel] = useState<'all' | number>('all');
  const [tab, setTab] = useState<WallTab>('all');
  const [semId, setSemId] = useState<number | undefined>(undefined);
  // Local "add to my plan" (no backend yet) — keyed by activity id.
  const [plan, setPlan] = useState<Set<number>>(new Set());

  // Current semester from the login session (getProfile already ran at login and stored it in
  // Redux) — no extra getProfile call here. The dropdown is Semester 1…current.
  const currentSem = useSelector(selectAuthProfile)?.semester ?? 0;
  // Descending so the current semester is first (e.g. 8, 7, … 1) and visible at the
  // top of the dropdown rather than scrolled off the bottom.
  const semOptions = useMemo(
    () => Array.from({ length: currentSem }, (_, i) => currentSem - i),
    [currentSem],
  );
  useEffect(() => {
    if (semId == null && currentSem > 0) setSemId(currentSem);
  }, [currentSem, semId]);
  const semLabel = semId != null ? `Semester ${semId}` : 'Semester';

  // Type options come from the API (getFeaturesList) — instant, not derived from feed.
  const featuresQuery = useQuery({
    queryKey: ['activitywall', 'features'],
    queryFn: fetchFeatures,
  });
  const features: FeatureOpt[] = useMemo(() => featuresQuery.data ?? [], [featuresQuery.data]);

  // Debounce the search box before it hits the server.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const phase = TABS.find((t) => t.k === tab)?.phase ?? 'all';
  const courseId = typeof courseSel === 'number' ? courseSel : undefined;
  const misc = courseSel === 'misc';
  const featureId = typeof typeSel === 'number' ? typeSel : undefined;
  const typeLabel =
    typeSel === 'all' ? ALL_TYPES : (features.find((f) => f.id === typeSel)?.name ?? ALL_TYPES);

  const query = useInfiniteQuery({
    queryKey: ['activitywall', phase, semId, courseSel, featureId, debounced],
    queryFn: ({ pageParam }) =>
      fetchActivityWall({
        phase,
        page: pageParam,
        pageSize: PAGE_SIZE,
        semesterId: semId,
        courseId,
        misc,
        featureIds: featureId != null ? String(featureId) : undefined,
        search: debounced,
      }),
    enabled: semId != null,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });

  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);

  // Filter-bar facets must NOT be scoped by the active course/type/phase, so the subject chips
  // + counts stay stable when a filter is picked. When the feed itself is UNFILTERED, its own
  // counts already ARE the full facets → reuse them and skip this extra request. Only when a
  // filter is active do we fetch the unfiltered facets separately (page_size=1, just the counts).
  const feedUnfiltered = phase === 'all' && courseSel === 'all' && typeSel === 'all';
  const facetsQuery = useQuery({
    queryKey: ['activitywall', 'facets', semId, debounced],
    queryFn: () =>
      fetchActivityWall({
        phase: 'all',
        page: 1,
        pageSize: 1,
        semesterId: semId,
        search: debounced,
      }),
    enabled: semId != null && !feedUnfiltered,
  });
  const counts = feedUnfiltered ? query.data?.pages[0]?.counts : facetsQuery.data?.counts;
  const subjects: SubjectCount[] = counts?.subjects ?? [];
  const miscCount = counts?.misc?.count ?? 0;
  const phaseCounts = counts?.phase ?? { all: 0, to_do: 0, graded: 0 };

  // Switching semester resets the course/type selection.
  useEffect(() => {
    setCourseSel('all');
    setTypeSel('all');
  }, [semId]);

  const anyFilter = courseSel !== 'all' || typeSel !== 'all' || !!debounced;
  const clearAll = (): void => {
    setCourseSel('all');
    setTypeSel('all');
    setSearch('');
  };

  // Open the activity in its own flow. Subjective (feature 3) and Case Studies
  // (feature 34) are wired; other features toast until their flows exist.
  const onAction = (a: FacultyItem): void => {
    const actionable =
      a.action === 'Start' ||
      a.action === 'Resume' ||
      a.action === 'View Result' ||
      // A submitted case study resolves to "Open" — open it so its own flow resumes to the
      // report (CaseStudyScreen runs studentViewCaseStudies + viewGroupDetails on entry).
      (a.featureId === 34 && a.action === 'Open');
    if (!actionable) {
      showToast(a.phaseLabel || a.action);
      return;
    }
    const parent = navigation.getParent() as
      | { navigate: (n: string, p?: unknown) => void }
      | undefined;
    if (a.action === 'View Result') void markSeenResults(a.activityId, a.featureId).catch(() => {});
    if (a.featureId === 1) {
      // Objective test. View Result → the results scorecard (gated server-side by the
      // results-release check). Otherwise the answering flow — `actionable` already limited
      // this to Start/Resume (backend phase 'ongoing' = now within start_time..end_time);
      // the Intro re-checks test_status server-side.
      if (a.action === 'View Result') {
        parent?.navigate('assessments', {
          screen: 'ObjectiveResults',
          params: { testId: a.activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        params: { kind: 'obj', testId: a.activityId },
      });
      return;
    }
    if (a.featureId === 4) {
      // Coding assessment. Start/Resume → the instructions/test flow; View Result → the
      // results screen. Both take a string id (= the activity/test id).
      parent?.navigate('coding-assessment', {
        screen:
          a.action === 'View Result' ? 'CodingAssessmentResult' : 'CodingAssessmentInstructions',
        params: { id: String(a.activityId) },
      });
      return;
    }
    if (a.featureId === 3) {
      parent?.navigate('subjective', {
        screen: 'Subjective',
        params: {
          questionnaireId: a.activityId,
          view: a.action === 'View Result' ? 'result' : undefined,
        },
      });
      return;
    }
    if (a.featureId === 34) {
      // The case-study flow drives Start / Resume / View Result from its own
      // viewGroupDetails state. The selection window + start time gate WHICH API it calls
      // and WHEN: student_choose picker (studentViewCaseStudies) until selectionEnd, then
      // viewGroupDetails; the pre-start Hang Tight / Group-forming screens until startTime.
      // selectionStart/End are non-null only for choosers.
      parent?.navigate('casestudy', {
        screen: 'CaseStudy',
        params: {
          assignmentId: a.activityId,
          selectionStart: a.selectionStart,
          selectionEnd: a.selectionEnd,
          startTime: a.start,
          endTime: a.end,
        },
      });
      return;
    }
    showToast(`${a.type} isn't available in the app yet`);
  };

  const addToPlan = (a: FacultyItem, target: string): void => {
    setPlan((p) => (p.has(a.activityId) ? p : new Set(p).add(a.activityId)));
    showToast(`Added to your plan · ${target}`);
  };

  const loadMore = (): void => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerSafe}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader
            title="From your faculty"
            subtitle="Everything your teachers have sent — search, filter, act"
            onBack={() => navigation.goBack()}
          />
        </View>
      </View>

      {/* Fixed filter bar — zIndexed so the dropdown menus paint above the feed. */}
      <View style={styles.filterBar}>
        <View style={styles.semRow}>
          <Text style={styles.semLabel}>Semester</Text>
          <WallDropdown
            label="Semester"
            value={semLabel}
            options={semOptions.map((n) => `Semester ${n}`)}
            onPick={(label) => setSemId(Number(label.replace('Semester ', '')))}
            align="left"
            alwaysShowValue
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.courseRow}
        >
          {[
            { key: 'all' as const, label: 'All', count: phaseCounts.all, sel: 'all' as const },
            ...subjects.map((s) => ({
              key: `s${s.id}`,
              label: s.name.trim(),
              count: s.count,
              sel: s.id,
            })),
            ...(counts?.misc
              ? [{ key: 'misc' as const, label: 'Misc', count: miscCount, sel: 'misc' as const }]
              : []),
          ].map((c) => {
            const on = courseSel === c.sel;
            return (
              <Touchable
                key={c.key}
                onPress={() => setCourseSel(c.sel)}
                style={[styles.chip, on ? styles.chipOn : null]}
              >
                <Text style={[styles.chipText, { color: on ? inkOn(PRIMARY) : T.ink }]}>
                  {c.label}
                </Text>
                <Text style={[styles.chipCount, { color: on ? inkOn(PRIMARY) : T.mutedSoft }]}>
                  {c.count}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Icon.search size={15} color={T.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search activities, faculty…"
              placeholderTextColor={T.mutedSoft}
              style={styles.searchInput}
            />
            {search ? (
              <Touchable onPress={() => setSearch('')}>
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            ) : null}
          </View>
          <WallDropdown
            label="Type"
            value={typeLabel}
            options={[ALL_TYPES, ...features.map((f) => f.name)]}
            onPick={(label) =>
              setTypeSel(
                label === ALL_TYPES ? 'all' : (features.find((f) => f.name === label)?.id ?? 'all'),
              )
            }
            align="right"
          />
        </View>

        <View style={styles.tabsRow}>
          <View style={styles.tabs}>
            {TABS.map((b) => {
              const on = tab === b.k;
              return (
                <Touchable
                  key={b.k}
                  onPress={() => setTab(b.k)}
                  style={[styles.tab, on ? styles.tabOn : null]}
                >
                  <Text style={[styles.tabText, { color: on ? T.ink : T.muted }]}>{b.label}</Text>
                  <Text style={[styles.tabCount, { color: on ? PRIMARY : T.mutedSoft }]}>
                    {phaseCounts[b.phase]}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          {anyFilter ? (
            <Touchable onPress={clearAll} style={styles.clear}>
              <Icon.refresh size={12} color={T.muted} />
              <Text style={styles.clearText}>Clear</Text>
            </Touchable>
          ) : null}
        </View>
      </View>

      {/* Body */}
      {query.isPending ? (
        <WallSkeleton />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Icon.search size={22} color={T.mutedSoft} />
          </View>
          <Text style={styles.emptyTitle}>Nothing matches</Text>
          <Text style={styles.emptySub}>Try clearing a filter or searching something else.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(a) => a.id}
          renderItem={({ item }) => (
            <FacultyActivity
              a={item}
              added={plan.has(item.activityId)}
              onAdd={addToPlan}
              onAction={onAction}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={[styles.feed, { paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <View style={styles.footer}>
                <ActivityIndicator color={PRIMARY} />
              </View>
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => void query.refetch()}
              tintColor={PRIMARY}
              colors={[PRIMARY]}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  headerSafe: { backgroundColor: T.surface },

  filterBar: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surface,
    gap: 11,
    zIndex: 30,
  },
  semRow: { flexDirection: 'row', alignItems: 'center', gap: 9, zIndex: 40 },
  semLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  courseRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingBottom: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  chipOn: { borderColor: PRIMARY, backgroundColor: PRIMARY },
  chipText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  chipCount: { fontSize: 11, fontFamily: FONTS.monoBold },

  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9, zIndex: 20 },
  searchBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: T.ink,
    fontFamily: FONTS.sans,
    padding: 0,
  },

  tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabs: { flexDirection: 'row', gap: 4 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  tabOn: { backgroundColor: T.chip },
  tabText: { fontSize: 12.5, fontFamily: FONTS.sansMedium },
  tabCount: { fontSize: 11.5, fontFamily: FONTS.mono, color: PRIMARY },
  clear: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  clearText: { fontSize: 12, color: T.muted },

  feed: { paddingTop: 14, paddingHorizontal: 16 },
  sep: { height: 9 },
  footer: { paddingVertical: 18, alignItems: 'center' },

  empty: { paddingVertical: 48, paddingHorizontal: 16, alignItems: 'center' },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  emptySub: { fontSize: 12.5, color: T.muted, marginTop: 3, textAlign: 'center' },
});
