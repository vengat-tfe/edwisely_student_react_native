// "Quizzes & tests" hub — prototype QuizzesScreen feed view. Semester + subject +
// search filters over the student's adaptive tests (GET /adaptive/getQuizzes, paged —
// loads the next page on scroll, filters the accumulated rows client-side). Subject
// names join from GET /getCourses. In-progress rows resume; completed rows retake.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import {
  Bar,
  HomeSkeleton,
  PageHeader,
  PrimaryButton,
  QuizListSkeleton,
  Ring,
  SearchBox,
} from '../components';
import { Icon } from '../Icons';
import { useCourses, useQuizzes } from '../hooks/usePracticeTests';
import { COURSE_TONES, FONTS, gradeColor, inkOn, ST, T, TONE, type Tone } from '../theme';
import type { PracticeSubject, PracticeTestsStackParamList, QuizRow } from '../types';

type Nav = NativeStackNavigationProp<PracticeTestsStackParamList>;
type Tab = 'active' | 'completed' | 'all';

/** "2024-01-15 10:30:00+05:30" → "Today" / "Yesterday" / "15 Jan" (best-effort). */
const relWhen = (stamp: string | undefined): string => {
  if (!stamp) return '';
  const d = new Date(stamp.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const day = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
};

export const PracticeHomeScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<PracticeTestsStackParamList, 'PracticeHome'>>();
  const insets = useSafeAreaInsets();
  const quizzesQ = useQuizzes();
  const coursesQ = useCourses();

  const [sem, setSem] = useState<number | null>(null);
  const [subjFilter, setSubjFilter] = useState<number | 'all'>('all');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const listRef = useRef<FlatList<QuizRow>>(null);
  // Horizontal chip bars keep their own scroll offset — reset them on focus so a returning
  // student always sees them scrolled back to the start (SEM / All), not their last position.
  const semScrollRef = useRef<ScrollView>(null);
  const subjScrollRef = useRef<ScrollView>(null);

  // Every time the hub gains focus (initial open + returning from a test/picker): reset ALL
  // filters back to their defaults AND pull fresh data — never reuse the previous view's
  // filters or values. `refetch` refs and setState setters are stable, so this fires once
  // per focus, not on every render.
  const { refetch: refetchQuizzes } = quizzesQ;
  const { refetch: refetchCourses } = coursesQ;
  useFocusEffect(
    useCallback(() => {
      setSem(null);
      setSubjFilter('all');
      setQ('');
      setTab('all');
      // Restore scroll to the initial state too — the vertical feed AND both horizontal chip
      // bars — so revisiting the hub is a clean reset, not the previous view's offsets.
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      semScrollRef.current?.scrollTo({ x: 0, animated: false });
      subjScrollRef.current?.scrollTo({ x: 0, animated: false });
      void refetchQuizzes();
      void refetchCourses();
      // Leaving the hub (to a test/result, or back) → drop the search keyboard so it isn't
      // still open when the user returns.
      return () => Keyboard.dismiss();
    }, [refetchQuizzes, refetchCourses]),
  );

  // Any filter change (tab, subject chip, or semester) shows a different set of rows — jump
  // back to the top rather than keeping the previous view's scroll offset.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [tab, subjFilter, sem]);

  // Accumulated rows across all fetched pages (the feed filters these client-side).
  const rows = useMemo(() => quizzesQ.data?.pages.flatMap((p) => p.quizzes) ?? [], [quizzesQ.data]);
  const courses = useMemo(() => coursesQ.data ?? [], [coursesQ.data]);

  const subjectByCsm = useMemo(() => {
    const m = new Map<number, PracticeSubject>();
    courses.forEach((c) => m.set(c.csm, c));
    return m;
  }, [courses]);
  // getQuizzes can reference a csm that getCourses doesn't return (unenrolled / dropped / remapped
  // subject), so there's no name to join. Show "Others" rather than leaking the raw id.
  const subjectName = (csm: number): string => subjectByCsm.get(csm)?.name ?? 'Others';
  const toneFor = (csm: number): Tone => {
    const i = courses.findIndex((c) => c.csm === csm);
    return COURSE_TONES[(i < 0 ? 0 : i) % COURSE_TONES.length]!;
  };

  // A "Start practice" insight deep-link (route.params.csm) pre-selects that subject's chip
  // and its semester once subjects load, then clears the param so it applies once (the focus
  // effect above still resets to "All" on a later return). If the csm isn't one of the
  // student's practice subjects, stay on "All" — mirrors the web (/practice/quizzes?csm=).
  const presetCsm = route.params?.csm;
  useEffect(() => {
    if (presetCsm == null || courses.length === 0) return;
    const subject = subjectByCsm.get(presetCsm);
    navigation.setParams({ csm: undefined });
    if (!subject) return;
    if (subject.semesterId != null) setSem(subject.semesterId);
    setSubjFilter(presetCsm);
  }, [presetCsm, courses.length, subjectByCsm, navigation]);

  // Semester chips — distinct semesters across test rows + courses, newest first.
  const semesters = useMemo(() => {
    const set = new Set<number>();
    rows.forEach((r) => {
      if (typeof r.semester_id === 'number') set.add(r.semester_id);
    });
    courses.forEach((c) => {
      if (c.semesterId != null) set.add(c.semesterId);
    });
    return [...set].sort((a, b) => b - a);
  }, [rows, courses]);
  const activeSem = sem ?? semesters[0] ?? null;

  const ql = q.trim().toLowerCase();
  // Search matches on the subject name only (not the quiz name / topics).
  const matchQ = (row: QuizRow): boolean =>
    !ql || subjectName(row.college_subject_mapping_id).toLowerCase().includes(ql);

  const inSem = useMemo(
    () => rows.filter((r) => activeSem == null || r.semester_id === activeSem),
    [rows, activeSem],
  );
  const subjectChips = useMemo(() => {
    const seen = new Map<number, number>();
    inSem.forEach((r) =>
      seen.set(r.college_subject_mapping_id, (seen.get(r.college_subject_mapping_id) ?? 0) + 1),
    );
    return [...seen.entries()].map(([csm, count]) => ({ csm, count }));
  }, [inSem]);

  const scoped = inSem.filter(
    (r) => (subjFilter === 'all' || r.college_subject_mapping_id === subjFilter) && matchQ(r),
  );
  const counts: Record<Tab, number> = {
    active: scoped.filter((r) => r.is_completed === 0).length,
    completed: scoped.filter((r) => r.is_completed === 1).length,
    all: scoped.length,
  };
  const shown =
    tab === 'all' ? scoped : scoped.filter((r) => r.is_completed === (tab === 'completed' ? 1 : 0));

  const openRunner = (row: QuizRow): void =>
    navigation.navigate('TestRunner', {
      practiceId: row.practice_id,
      csm: row.college_subject_mapping_id,
      subjectName: subjectName(row.college_subject_mapping_id),
      scopeLabel: `${row.topics.length} topic${row.topics.length !== 1 ? 's' : ''}`,
      topics: row.topics,
      totalQuestions: row.total_questions,
    });
  // Start / Resume / Analyse all open the runner with the row's practice_id — it boots into
  // the exam (active/in-progress) or straight into the results-analysis phase (completed rows,
  // where getNextQuestion returns "already completed"). Retake lives on the analysis screen.

  const renderCard = ({ item: row }: { item: QuizRow }): JSX.Element => {
    const t = toneFor(row.college_subject_mapping_id);
    const done = row.is_completed === 1;
    const started = row.answered_count > 0; // Resume (answered) vs Start (untouched)
    const score = Math.round(row.performance ?? 0);
    const sc = done ? gradeColor(score) : t.solid;
    const progressPct = row.total_questions ? (row.answered_count / row.total_questions) * 100 : 0;
    // COMPLETED (finished, green) · IN PROGRESS (has answers, Resume) · ACTIVE (0 answers,
    // Start) — both non-completed states use the subject's violet tone.
    const status = done
      ? { label: 'COMPLETED', bg: ST.successSoft, fg: ST.success }
      : started
        ? { label: 'IN PROGRESS', bg: t.soft, fg: t.ink }
        : { label: 'ACTIVE', bg: t.soft, fg: t.ink };
    return (
      <View style={styles.card}>
        <View style={styles.cardChips}>
          <View style={[styles.subjChip, { backgroundColor: t.soft }]}>
            <Text style={[styles.subjChipText, { color: t.ink }]} numberOfLines={1}>
              {subjectName(row.college_subject_mapping_id)}
            </Text>
          </View>
          <Text style={styles.scopeText}>
            {row.topics.length} topic{row.topics.length !== 1 ? 's' : ''} · {row.total_questions} Qs
          </Text>
          <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusPillText, { color: status.fg }]}>{status.label}</Text>
          </View>
        </View>
        {/* Title = the quiz's server-built name (topic combination); the subject name already
            shows in the chip above. Fall back to the subject name if a row lacks a name. */}
        <Text style={styles.cardTitle} numberOfLines={2}>
          {row.name || subjectName(row.college_subject_mapping_id)}
        </Text>
        {/* Time period / status line: completed → relative date · in-progress → answered/total
            · active → question count. */}
        <Text style={styles.cardWhen}>
          {done
            ? relWhen(row.end_time)
            : started
              ? `In progress · ${row.answered_count}/${row.total_questions}`
              : `~${row.total_questions} questions · adaptive`}
        </Text>
        {done ? (
          <View style={styles.cardFoot}>
            <Ring value={score} size={48} stroke={6} color={sc} track={T.surfaceAlt}>
              <Text style={[styles.ringText, { color: sc }]}>{score}%</Text>
            </Ring>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.correctText}>
                {row.correct_questions ?? 0}/{row.total_questions} correct
              </Text>
              <Text style={styles.correctSub}>
                {score >= 80
                  ? 'Strong attempt'
                  : score >= 60
                    ? 'Room to improve'
                    : 'Revisit this topic'}
              </Text>
            </View>
            <Touchable
              accessibilityLabel="Analyse"
              onPress={() => openRunner(row)}
              style={styles.retakeBtn}
            >
              <Icon.barChart size={12} color={T.muted} />
              <Text style={styles.retakeText}>Analyse</Text>
            </Touchable>
          </View>
        ) : (
          <View style={styles.cardFoot}>
            {started ? (
              <View style={{ flex: 1 }}>
                <Bar value={progressPct} color={t.solid} height={7} track={T.surfaceAlt} />
              </View>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <PrimaryButton
              label={started ? 'Resume' : 'Start'}
              onPress={() => openRunner(row)}
              // Fixed primary plum so Start and Resume are always the same colour across all
              // subjects (not the per-subject alternating tone).
              tone={TONE}
              lead={Icon.play}
              height={36}
              fontSize={12.5}
              style={{ paddingHorizontal: 15, flexShrink: 0 }}
            />
          </View>
        )}
      </View>
    );
  };

  const empty = (
    <View style={styles.emptyBox}>
      <View style={[styles.emptyIcon, { backgroundColor: TONE.soft }]}>
        <Icon.target size={19} color={TONE.solid} />
      </View>
      <Text style={styles.emptyTitle}>
        No {tab === 'all' ? '' : `${tab === 'active' ? 'active' : 'completed'} `}quizzes here
      </Text>
      <Text style={styles.emptyBody}>
        Start a new practice quiz on any subject and topic — questions adapt to your level as you
        go.
      </Text>
      <PrimaryButton
        label="New quiz"
        onPress={() => navigation.navigate('SubjectPicker')}
        lead={Icon.plus}
        height={40}
        fontSize={13}
        style={{ paddingHorizontal: 17, marginTop: 14, alignSelf: 'center' }}
      />
    </View>
  );

  // First load (no data yet) → full-screen skeleton (filters can't render without data).
  // Refetch WITH data (focus / pull-to-refresh) → keep the real filters, shimmer only the
  // card list. Loading the NEXT page → keep the list, show a footer spinner (not a shimmer).
  const initialLoading = quizzesQ.isPending || coursesQ.isPending;
  const loadingMore = quizzesQ.isFetchingNextPage;
  const refreshing =
    !initialLoading && !loadingMore && (quizzesQ.isFetching || coursesQ.isFetching);

  return (
    <View style={styles.screen}>
      <View style={{ height: insets.top, backgroundColor: T.surface }} />
      <PageHeader
        title="Quizzes & tests"
        subtitle="Practice tests by subject — resume one or start new"
        onBack={() => navigation.goBack()}
        right={
          <PrimaryButton
            label="New"
            onPress={() => navigation.navigate('SubjectPicker')}
            lead={Icon.plus}
            height={34}
            fontSize={12.5}
            style={{ paddingHorizontal: 13 }}
          />
        }
      />
      {initialLoading ? (
        <HomeSkeleton />
      ) : (
        <>
          <View style={styles.filters}>
            <ScrollView
              ref={semScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              // Same as the subject chips below: don't let a chip tap dismiss the keyboard.
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.chipRow}>
                <Text style={styles.semLabel}>SEM</Text>
                {semesters.map((s) => {
                  const on = s === activeSem;
                  return (
                    <Touchable
                      key={s}
                      accessibilityLabel={`Semester ${s}`}
                      onPress={() => setSem(s)}
                      style={[
                        styles.filterChip,
                        {
                          borderColor: on ? TONE.solid : T.line,
                          backgroundColor: on ? TONE.solid : T.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.filterChipText, { color: on ? inkOn(TONE.solid) : T.ink }]}
                      >
                        Semester {s}
                      </Text>
                    </Touchable>
                  );
                })}
              </View>
            </ScrollView>
            <SearchBox value={q} onChange={setQ} placeholder="Search by subject..." />
            {subjectChips.length > 0 ? (
              <ScrollView
                ref={subjScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                // Keep the keyboard open when a chip is tapped mid-search — without this the
                // ScrollView's default ('never') dismisses it on the first tap, so switching
                // subjects closed the keyboard (the All/Active/Completed control is a plain View,
                // which is why it never had the problem). 'handled' lets the chip's onPress win
                // while a tap on empty scroll space still dismisses.
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.chipRow}>
                  {[{ csm: 'all' as const, count: inSem.length }, ...subjectChips].map((s) => {
                    const on = subjFilter === s.csm;
                    const label = s.csm === 'all' ? 'All' : subjectName(s.csm);
                    return (
                      <Touchable
                        key={String(s.csm)}
                        accessibilityLabel={label}
                        onPress={() => setSubjFilter(s.csm)}
                        style={[
                          styles.filterChip,
                          {
                            borderColor: on ? TONE.solid : T.line,
                            backgroundColor: on ? TONE.solid : T.surface,
                            paddingHorizontal: 11,
                            flexDirection: 'row',
                            gap: 6,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.filterChipText, { color: on ? inkOn(TONE.solid) : T.ink }]}
                          numberOfLines={1}
                        >
                          {label}
                        </Text>
                        <Text
                          style={[
                            styles.filterChipCount,
                            { color: on ? inkOn(TONE.solid) : T.mutedSoft },
                          ]}
                        >
                          {s.count}
                        </Text>
                      </Touchable>
                    );
                  })}
                </View>
              </ScrollView>
            ) : null}
            <View style={styles.segmented}>
              {(
                [
                  { k: 'all', label: 'All' },
                  { k: 'active', label: 'Active' },
                  { k: 'completed', label: 'Completed' },
                ] as { k: Tab; label: string }[]
              ).map((b) => {
                const on = tab === b.k;
                return (
                  <Touchable
                    key={b.k}
                    accessibilityLabel={b.label}
                    onPress={() => setTab(b.k)}
                    style={[styles.segBtn, on && styles.segBtnOn]}
                  >
                    <Text style={[styles.segText, on && styles.segTextOn]}>{b.label}</Text>
                    <Text style={[styles.segCount, { color: on ? TONE.solid : T.mutedSoft }]}>
                      {counts[b.k]}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
          </View>
          {refreshing ? (
            // Pull-to-refresh / focus-refetch: filters above stay put, only the data
            // area shimmers until the fresh rows arrive.
            <QuizListSkeleton />
          ) : (
            <FlatList
              ref={listRef}
              data={shown}
              keyExtractor={(row) => String(row.practice_id)}
              renderItem={renderCard}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={empty}
              // Reached the last loaded row → pull the next page from the API.
              onEndReachedThreshold={0.3}
              onEndReached={() => {
                if (quizzesQ.hasNextPage && !quizzesQ.isFetchingNextPage) {
                  void quizzesQ.fetchNextPage();
                }
              }}
              ListFooterComponent={
                loadingMore ? (
                  <View style={styles.footerLoader}>
                    <ActivityIndicator color={TONE.solid} />
                  </View>
                ) : null
              }
              refreshControl={
                // The pull gesture triggers the refetch; the card shimmer (shown while
                // `refreshing`) is the indicator, so the native spinner stays off.
                <RefreshControl
                  refreshing={false}
                  onRefresh={() => {
                    void refetchQuizzes();
                    void refetchCourses();
                  }}
                  tintColor={TONE.solid}
                  colors={[TONE.solid]}
                />
              }
            />
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  filters: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    paddingTop: 11,
    paddingBottom: 10,
    paddingHorizontal: 16,
    gap: 9,
  },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  semLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    letterSpacing: 0.5,
    marginRight: 2,
  },
  filterChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  filterChipCount: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  segmented: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    padding: 3,
    alignSelf: 'flex-start',
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 7,
  },
  segBtnOn: {
    backgroundColor: T.surface,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segText: { fontSize: 12, fontFamily: FONTS.sansMedium, color: T.muted },
  segTextOn: { fontFamily: FONTS.sansBold, color: T.ink },
  segCount: { fontSize: 11, fontFamily: FONTS.mono },
  listContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28, gap: 11 },
  footerLoader: { paddingVertical: 18, alignItems: 'center' },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 15,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  subjChip: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    maxWidth: 160,
    // Shrinks (with an ellipsis) so the status pill always stays on this same line,
    // even on the narrowest devices — never wraps to a second row.
    flexShrink: 1,
    minWidth: 0,
  },
  subjChipText: { fontSize: 10, fontFamily: FONTS.monoBold },
  scopeText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, flexShrink: 0 },
  statusPill: {
    marginLeft: 'auto',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
    flexShrink: 0,
  },
  statusPillText: { fontSize: 9.5, fontFamily: FONTS.monoBold, letterSpacing: 0.4 },
  cardTitle: {
    fontSize: 15,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  cardWhen: { fontSize: 11, color: T.mutedSoft, marginTop: 3, fontFamily: FONTS.mono },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 13 },
  ringText: { fontSize: 12.5, fontFamily: FONTS.monoExtraBold },
  correctText: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  correctSub: { fontSize: 11, color: T.muted, marginTop: 1 },
  retakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexShrink: 0,
  },
  retakeText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  emptyBox: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 15,
    paddingVertical: 34,
    paddingHorizontal: 22,
    alignItems: 'center',
    marginTop: 8,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },
  emptyTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  emptyBody: {
    fontSize: 12.5,
    color: T.muted,
    marginTop: 4,
    lineHeight: 19,
    textAlign: 'center',
  },
});
