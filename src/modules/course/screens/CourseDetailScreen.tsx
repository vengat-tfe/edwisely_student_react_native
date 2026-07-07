// Course detail — 1:1 with the prototype's CourseDetailPage. Hero + 5 tabs
// (Overview / Study / Tasks / Practice / Analytics) + material/deck/leaderboard/
// syllabus sheets. Transcribed from the prototype's inline styles.
// Data: getCourseOverview / getStudyContent / getUnitStudyContent / getPracticeTestsInfo
// + the activity wall scoped to this subject (Tasks). Cards without any backing API
// keep the prototype's derived/mock values (approved) — marked ⚠️ MOCK below.
import { useCallback, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { EmptyState, Loader, Touchable } from '@core/components';
import {
  ensureOnline,
  hideLoader,
  showAlert,
  showLoader,
  showToast,
  withLoader,
} from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { markSeenResults, type FacultyItem, type WallPageResult } from '@modules/activitywall';
import { catchupApi, catchupKeys } from '@modules/catchup';
import { plannerApi, type BucketHint } from '@modules/planner';

import {
  Avatar,
  Bar,
  CourseDetailSkeleton,
  DeckViewer,
  GradientBg,
  Icon,
  LeaderboardSheet,
  MaterialViewer,
  Ring,
  SolidButton,
  SubHead,
  SyllabusDrawer,
  DeadlineChooser,
} from '../components';
import type { IconProps } from '../Icons';
import { featureMeta, reasonMeta, spotlightIcon, TASK_STATUS, type TaskChipKey } from '../uiMaps';
import {
  COURSE_TONES,
  FONTS,
  gradeColor,
  inkOn,
  ORANGE,
  serifBold,
  ST,
  T,
  TEAL,
  type Tone,
} from '../theme';
import { courseApi } from '../services/courseApi';
import {
  courseKeys,
  useCourseOverview,
  useCourseTasks,
  usePlannedKeys,
  usePracticeTests,
  useStudyContent,
  useTrackCardProgress,
  useUnitStudyContent,
} from '../hooks/useCourseOverview';
import type {
  CoMaterial,
  CoPracticeTest,
  CoSpotlight,
  CoTopicRef,
  CourseOverview,
  CourseStackParamList,
  PracticeTestsInfo,
  SubjectRef,
  SylUnitVM,
  UnitStudyContent,
  UnitTopic,
} from '../types';

type TabKey = 'overview' | 'study' | 'tasks' | 'practice' | 'grades';

const initialsOf = (name: string, strip = ''): string =>
  name
    .replace(strip, '')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

// "YYYY-MM-DD HH:MM:SS" → Date (Hermes needs the 'T' separator, not a space).
const parseDT = (s: string): Date => new Date(s.replace(' ', 'T'));
const fmtWhen = (s: string | null): string => {
  if (!s) return '';
  const d = parseDT(s);
  if (isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString(
    'en-US',
    { hour: 'numeric', minute: '2-digit' },
  )}`;
};

/** All decks (topics) of a unit, flattened across its syllabuses in order. */
const unitTopics = (unit: UnitStudyContent | undefined): UnitTopic[] =>
  (unit?.syllabuses ?? []).flatMap((s) => s.topics ?? []);

/** The deck (topic) index inside `topics` that contains `deckId`, else -1. */
const deckIndexOf = (topics: UnitTopic[], deckId: number | null | undefined): number =>
  deckId == null ? -1 : topics.findIndex((t) => t.cards.some((c) => c.deck_id === deckId));

// ── API → view-model helpers ──
const materialIcon = (m: CoMaterial): ComponentType<IconProps> => {
  const ft = (m.file_type ?? '').toLowerCase();
  if (ft.includes('video') || ft === 'mp4' || ft === 'mov' || ft === 'webm') return Icon.play;
  if (ft === 'pdf') return Icon.book;
  return Icon.docs;
};
const materialMeta = (m: CoMaterial): string =>
  [
    (m.file_type ?? 'file').toUpperCase(),
    m.readtime ? `${m.readtime} min` : null,
    m.faculty_name?.trim() || null,
  ]
    .filter(Boolean)
    .join(' · ');

// The syllabus tree mapped for the drawer + overview syllabus card. "Topics" in the
// UI = the syllabus_names entries (matches the web app's unit topic lists).
const syllabusUnits = (overview: CourseOverview | undefined): SylUnitVM[] => {
  const wl = overview?.where_u_left;
  return (overview?.syllabus?.syllabus ?? []).map((u) => ({
    unitId: u.unit_id,
    name: u.unit_name,
    pct: Math.round(u.course_completion ?? 0),
    current: wl?.unit_id != null && wl.unit_id === u.unit_id,
    topics: (u.syllabus_names ?? []).map((sn) => ({
      name: sn.syllabus_name,
      done: (sn.completion ?? 0) >= 100,
      current: wl?.syllabus_name != null && wl.syllabus_name === sn.syllabus_name,
    })),
  }));
};

/** Deck-viewer launch payload — a unit's decks + which deck/card to open. */
interface DeckOpen {
  unitId: number;
  topics: UnitTopic[];
  index: number;
  startCardId?: number | null;
}

type RootNav = { navigate: (name: string, params?: unknown) => void } | undefined;

export const CourseDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<CourseStackParamList, 'CourseDetail'>>();
  const params = route.params;
  const qc = useQueryClient();
  const profile = useSelector(selectAuthProfile);

  const ref = useMemo<SubjectRef>(
    () => ({
      csmId: params.csmId,
      sectionId: params.sectionId,
      ...(params.accountId ? { accountId: params.accountId } : {}),
    }),
    [params.csmId, params.sectionId, params.accountId],
  );
  const csmId = params.csmId;
  const tone: Tone = COURSE_TONES[(params.toneIndex ?? 0) % COURSE_TONES.length] ?? ORANGE;
  const status = TASK_STATUS(tone);

  // Server state. Overview drives the landing skeleton; study/practice/tasks power
  // their tabs; the tasks query ALSO feeds the tab badge, so it fetches eagerly.
  // Errors surface via the global popup (no inline handling).
  const { data: overview, isLoading: ovLoading } = useCourseOverview(ref);
  const { data: study, isLoading: studyLoading } = useStudyContent(ref);
  const { data: practice, isLoading: practiceLoading } = usePracticeTests(ref);
  const tasksQuery = useCourseTasks(csmId, profile?.semester);
  const plannedQuery = usePlannedKeys();
  const trackCard = useTrackCardProgress();

  const heroFaculty = params.faculty ?? overview?.faculty_details?.faculty_name ?? '';
  const heroPct = Math.round(params.completionPct ?? 0);
  const sylUnits = useMemo(() => syllabusUnits(overview), [overview]);

  const [tab, setTab] = useState<TabKey>('overview');
  const [deck, setDeck] = useState<DeckOpen | null>(null);
  const [material, setMaterial] = useState<CoMaterial | null>(null);
  const [lbOpen, setLbOpen] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  // Study selection is the unit_id ('materials' for the materials panel). null until
  // data arrives → resolved to the where-you-left unit, else the first unit.
  const [studySel, setStudySel] = useState<number | 'materials' | null>(null);
  // Session-local "just planned" set (instant ✓); persistent ✓ comes from plannedKeys.
  const [plan, setPlan] = useState<Set<number>>(new Set());
  const [planPick, setPlanPick] = useState<string | null>(null);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const scrollRef = useRef<ScrollView>(null);
  // Set when navigating INTO an activity — on refocus the tasks silently refresh.
  const openedActivityRef = useRef(false);

  const wl = overview?.where_u_left;
  const resumeUnitId = wl?.unit_id ?? null;
  const selUnitId: number | 'materials' | null =
    studySel ?? resumeUnitId ?? study?.units[0]?.unit_id ?? null;
  // Prefetch the where-you-left unit so "Continue where you left off" opens instantly.
  useUnitStudyContent(ref, resumeUnitId);

  const plannedKeys = useMemo(() => new Set(plannedQuery.data ?? []), [plannedQuery.data]);
  const isPlanned = (a: FacultyItem): boolean =>
    plan.has(a.activityId) || plannedKeys.has(`${a.featureId}:${a.activityId}`);

  useFocusEffect(
    useCallback(() => {
      if (openedActivityRef.current) {
        openedActivityRef.current = false;
        void qc.invalidateQueries({ queryKey: courseKeys.tasks(csmId) });
      }
    }, [qc, csmId]),
  );

  const goTab = (k: TabKey): void => {
    setTab(k);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  // "Continue where you left off" → the exact deck/card from where_u_left. The unit
  // content is usually prefetched (Study tab mounts a query for the resume unit);
  // fall back to a one-off fetch behind the global loader.
  const openResume = (): void => {
    if (!wl || wl.deck_id == null || wl.unit_id == null) return;
    const unitId = wl.unit_id;
    setStudySel(unitId);
    setTab('study');
    const open = (content: UnitStudyContent): void => {
      const topics = unitTopics(content);
      if (!topics.length) return;
      const di = deckIndexOf(topics, wl.deck_id);
      setDeck({ unitId, topics, index: di < 0 ? 0 : di, startCardId: wl.card_id ?? null });
    };
    const cached = qc.getQueryData<UnitStudyContent>(courseKeys.unit(csmId, unitId));
    if (cached) {
      open(cached);
      return;
    }
    showLoader('Opening…');
    qc.fetchQuery({
      queryKey: courseKeys.unit(csmId, unitId),
      queryFn: () => courseApi.getUnitStudyContent(csmId, unitId),
    })
      .then(open)
      .catch((e: unknown) => {
        if (!isOfflineError(e)) showAlert('Could not open where you left off. Please try again.');
      })
      .finally(hideLoader);
  };

  // POST /buildTrack → seed the runner cache → open the catch-up runner (same flow
  // as the catchup module's own picker). Used by "Start a catch-up" + spotlight.
  const buildAndStartTrack = (topics: CoTopicRef[]): void => {
    if (!topics.length || !ensureOnline()) return;
    showLoader('Building your track…');
    catchupApi
      .buildTrack({ csm: csmId, topics })
      .then((runner) => {
        qc.setQueryData(catchupKeys.track(runner.id), runner);
        void qc.invalidateQueries({ queryKey: catchupKeys.tracks() });
        showToast('Catch-up track started');
        (navigation.getParent() as RootNav)?.navigate('catchup', {
          screen: 'TrackRunner',
          params: { trackId: runner.id },
        });
      })
      .catch((e: unknown) => {
        if (!isOfflineError(e)) showAlert('Could not build the track. Please try again.');
      })
      .finally(hideLoader);
  };

  const onSpotlightAction = (s: CoSpotlight): void => {
    const p = s.action?.primary;
    const topics = p?.payload?.topics ?? [];
    if (p?.dest === 'improve' && topics.length) {
      buildAndStartTrack(topics);
      return;
    }
    if (p?.label) showToast(p.label);
  };

  // Open a task in its own flow — transcribed from the Activity Wall's onAction so
  // both surfaces route identically (origin 'course' returns here after submit).
  const onTaskAction = (a: FacultyItem): void => {
    const isCaseStudyOpen = a.featureId === 34 && a.action === 'Open';
    const actionable = a.buttonPhase != null || isCaseStudyOpen;
    if (!actionable) {
      showToast(a.phaseLabel || a.action);
      return;
    }
    openedActivityRef.current = true;
    const viewResults = a.buttonPhase === 'view_results';
    const parent = navigation.getParent() as RootNav;
    if (viewResults) void markSeenResults(a.activityId, a.featureId).catch(() => {});
    if (a.featureId === 1) {
      if (viewResults) {
        parent?.navigate('assessments', {
          screen: 'ObjectiveResults',
          params: { testId: a.activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        params: { kind: 'obj', testId: a.activityId, origin: 'course' },
      });
      return;
    }
    if (a.featureId === 4) {
      parent?.navigate('coding-assessment', {
        screen: viewResults ? 'CodingAssessmentResult' : 'CodingAssessmentInstructions',
        params: { id: String(a.activityId) },
      });
      return;
    }
    if (a.featureId === 3) {
      parent?.navigate('subjective', {
        screen: 'Subjective',
        params: {
          questionnaireId: a.activityId,
          view: viewResults ? 'result' : undefined,
        },
      });
      return;
    }
    if (a.featureId === 34) {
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

  // DeadlineChooser → planner {dueDatetime, bucketHint} (IST-local, no Z, 23:59).
  const planDeadline = (
    label: string,
    picked?: Date,
  ): { dueISO: string | null; bucketHint: BucketHint } => {
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const iso = (d: Date): string =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}T23:59`;
    const dow = today0.getDay();
    const daysToSun = dow === 0 ? 0 : 7 - dow;
    if (label === 'Today') return { dueISO: iso(today0), bucketHint: 'today' };
    if (label === 'Tomorrow') {
      const d = new Date(today0);
      d.setDate(d.getDate() + 1);
      return { dueISO: iso(d), bucketHint: 'tomorrow' };
    }
    if (label === 'This weekend') {
      const d = new Date(today0);
      d.setDate(d.getDate() + daysToSun);
      return { dueISO: iso(d), bucketHint: 'this_week' };
    }
    if (picked) {
      const d = new Date(picked.getFullYear(), picked.getMonth(), picked.getDate());
      const diff = Math.round((d.getTime() - today0.getTime()) / 86400000);
      const bucketHint: BucketHint =
        diff <= 0 ? 'today' : diff === 1 ? 'tomorrow' : diff <= daysToSun ? 'this_week' : 'later';
      return { dueISO: iso(d), bucketHint };
    }
    return { dueISO: null, bucketHint: 'today' };
  };

  // Persist the activity to My Planner (backend links it via activity_type/activity_id).
  const addToPlan = (a: FacultyItem, label: string, picked?: Date): void => {
    if (isPlanned(a)) return;
    if (!ensureOnline()) return;
    const { dueISO, bucketHint } = planDeadline(label, picked);
    void withLoader('Adding…', () =>
      plannerApi.insertTask({
        title: a.title.slice(0, 250),
        dueDatetime: dueISO,
        timeOfDay: null,
        bucketHint,
        activityType: a.featureId,
        activityId: a.activityId,
      }),
    )
      .then((res) => {
        setPlan((p) => new Set(p).add(a.activityId));
        void qc.invalidateQueries({ queryKey: courseKeys.planned });
        showToast(res.message || 'Added to your plan');
      })
      .catch((e: unknown) => {
        if (isOfflineError(e)) return;
        showAlert('Could not add to your plan. Please try again.');
      });
  };

  // Fire-and-forget card telemetry (feeds where_u_left + progress).
  const onCardSeen = (card: { id: number; deck_id: number }, secs: number): void => {
    trackCard.mutate({
      college_subject_mapping_id: csmId,
      deck_id: card.deck_id,
      topic_concept_summary_id: card.id,
      // Cap so a backgrounded viewer doesn't report hours on one card.
      time_spent_in_sec: Math.min(Math.max(Math.round(secs), 0), 1800),
    });
  };

  // Deck closed → progress + where-you-left moved server-side; refresh both.
  const onDeckClose = (): void => {
    const unitId = deck?.unitId;
    setDeck(null);
    if (unitId != null) void qc.invalidateQueries({ queryKey: courseKeys.unit(csmId, unitId) });
    void qc.invalidateQueries({ queryKey: courseKeys.overview(csmId, params.sectionId) });
  };

  const toDoCount = tasksQuery.data?.counts.phase.to_do ?? 0;
  const TABS: { k: TabKey; label: string; icon: ComponentType<IconProps>; badge?: number }[] = [
    { k: 'overview', label: 'Overview', icon: Icon.home },
    { k: 'study', label: 'Study', icon: Icon.book },
    { k: 'tasks', label: 'Tasks', icon: Icon.docs, badge: toDoCount },
    { k: 'practice', label: 'Practice', icon: Icon.target },
    { k: 'grades', label: 'Analytics', icon: Icon.trend },
  ];

  return (
    <View style={styles.root}>
      {/* Hero */}
      <View
        style={[styles.hero, { paddingTop: insets.top + 12 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        <GradientBg
          width={heroSize.w}
          height={heroSize.h}
          tone={tone}
          hexSize={130}
          hexTop={-34}
          hexRight={-18}
          id="cd-hero"
        />
        <View style={styles.heroRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.heroBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={styles.heroAvatar}>
            <Text style={styles.heroAvatarText}>{initialsOf(params.name)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroCode}>
              {[params.code, heroFaculty].filter(Boolean).join(' · ')}
            </Text>
            <Text style={styles.heroName} numberOfLines={1}>
              {params.name}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Syllabus"
            onPress={() => setSyllabusOpen(true)}
            style={styles.heroBtn}
          >
            <Icon.book size={16} color="#fff" />
          </Touchable>
          <Ring value={heroPct} size={48} stroke={5} color="#fff" track="rgba(255,255,255,0.3)">
            <Text style={styles.heroRing}>{heroPct}%</Text>
          </Ring>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {TABS.map((t) => {
            const on = tab === t.k;
            const TI = t.icon;
            return (
              <Touchable
                key={t.k}
                accessibilityLabel={t.label}
                onPress={() => goTab(t.k)}
                style={[styles.tab, on ? { borderBottomColor: tone.solid } : null]}
              >
                <TI size={15} color={on ? tone.solid : T.mutedSoft} />
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: on ? tone.ink : T.muted,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {t.label}
                </Text>
                {t.badge && t.badge > 0 ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{t.badge}</Text>
                  </View>
                ) : null}
              </Touchable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView ref={scrollRef} style={styles.flex1} showsVerticalScrollIndicator={false}>
        {tab === 'overview' ? (
          <OverviewTab
            tone={tone}
            overview={overview}
            ovLoading={ovLoading}
            sylUnits={sylUnits}
            tasks={tasksQuery.data}
            goTab={goTab}
            openResume={openResume}
            openSyllabus={() => setSyllabusOpen(true)}
            onStartCatchup={buildAndStartTrack}
            onSpotlightAction={onSpotlightAction}
          />
        ) : null}
        {tab === 'study' ? (
          <StudyTab
            tone={tone}
            subjectRef={ref}
            study={study}
            studyLoading={studyLoading}
            sylUnits={sylUnits}
            resumeUnitId={resumeUnitId}
            selUnitId={selUnitId}
            setStudySel={setStudySel}
            setMaterial={setMaterial}
            openDeck={setDeck}
          />
        ) : null}
        {tab === 'tasks' ? (
          <TasksTab
            tone={tone}
            status={status}
            tasks={tasksQuery.data}
            tasksLoading={tasksQuery.isPending}
            isPlanned={isPlanned}
            planPick={planPick}
            setPlanPick={setPlanPick}
            onAction={onTaskAction}
            onPlan={addToPlan}
          />
        ) : null}
        {tab === 'practice' ? (
          <PracticeTab
            tone={tone}
            practice={practice}
            overview={overview}
            loading={practiceLoading}
            rank={overview?.stats?.rank ?? 0}
            onStartAdaptive={() => {
              (navigation.getParent() as RootNav)?.navigate('assessments', {
                screen: 'AssessmentsIntro',
                params: { kind: 'adp', origin: 'course' },
              });
            }}
            openLb={() => setLbOpen(true)}
          />
        ) : null}
        {tab === 'grades' ? (
          <AnalyticsTab
            name={params.name}
            code={params.code ?? null}
            performance={params.performance ?? 0}
            tone={tone}
            overview={overview}
            practice={practice}
            tasks={tasksQuery.data}
            sylUnits={sylUnits}
            goTab={goTab}
            openLb={() => setLbOpen(true)}
          />
        ) : null}
      </ScrollView>

      {/* Sheets */}
      {deck ? (
        <DeckViewer
          topics={deck.topics}
          deckIndex={deck.index}
          startCardId={deck.startCardId}
          tone={tone}
          insets={insets}
          onCardSeen={onCardSeen}
          onClose={onDeckClose}
        />
      ) : null}
      {material ? (
        <MaterialViewer
          material={material}
          tone={tone}
          insets={insets}
          onClose={() => setMaterial(null)}
        />
      ) : null}
      {lbOpen ? (
        <LeaderboardSheet
          name={params.name}
          seed={params.code ?? params.name}
          rank={overview?.stats?.rank ?? 0}
          you={profile?.name}
          tone={tone}
          insets={insets}
          onClose={() => setLbOpen(false)}
        />
      ) : null}
      {syllabusOpen ? (
        <SyllabusDrawer
          units={sylUnits}
          tone={tone}
          insets={insets}
          onClose={() => setSyllabusOpen(false)}
          onJump={(unitId) => {
            setStudySel(unitId);
            setTab('study');
            scrollRef.current?.scrollTo({ y: 0, animated: false });
            setSyllabusOpen(false);
          }}
        />
      ) : null}
    </View>
  );
};

// ─────────────────────────────── shared bits ───────────────────────────────
const Eyebrow = ({ children }: { children: ReactNode }): JSX.Element => (
  <Text style={styles.eyebrow}>{children}</Text>
);

// ⚠️ MOCK (approved 2026-07-07): no announcement / next-class / office-hours /
// schedule APIs exist yet (the web app hides these; the prototype shows them).
// Prototype default copy ships until real endpoints land.
const MOCK_ANNOUNCEMENT = {
  title: 'Welcome to the course',
  when: 'This week',
  body: 'Materials and the weekly plan are posted here. Check the Tasks tab for what is due.',
};
const MOCK_NEXT_CLASS = { when: 'This week', topic: 'Next topic' };
const MOCK_SCHEDULE = [{ day: 'Mon', time: '10:00 AM', room: 'TBA', mode: 'Lecture' }];
const MOCK_OFFICE_HOURS = 'By appointment';

// ─────────────────────────────────── OVERVIEW ───────────────────────────────
const OverviewTab = ({
  tone,
  overview,
  ovLoading,
  sylUnits,
  tasks,
  goTab,
  openResume,
  openSyllabus,
  onStartCatchup,
  onSpotlightAction,
}: {
  tone: Tone;
  overview?: CourseOverview;
  ovLoading?: boolean;
  sylUnits: SylUnitVM[];
  tasks?: WallPageResult;
  goTab: (k: TabKey) => void;
  openResume: () => void;
  openSyllabus: () => void;
  onStartCatchup: (topics: CoTopicRef[]) => void;
  onSpotlightAction: (s: CoSpotlight) => void;
}): JSX.Element => {
  const st = overview?.stats;
  const nTopics = sylUnits.reduce((a, u) => a + u.topics.length, 0);
  const sylPct = sylUnits.length
    ? Math.round(sylUnits.reduce((a, u) => a + u.pct, 0) / sylUnits.length)
    : 0;
  const unitsDone = sylUnits.filter((u) => u.pct === 100).length;

  const slipping = useMemo(() => overview?.where_you_are_slipping ?? [], [overview]);
  // "Start a catch-up" builds a track over ALL slipping topics (deduped by code).
  const slipTopics: CoTopicRef[] = useMemo(() => {
    const seen = new Set<string>();
    const out: CoTopicRef[] = [];
    for (const s of slipping) {
      for (const t of s.action?.params?.topics ?? (s.topic ? [s.topic] : [])) {
        if (t?.code && !seen.has(t.code)) {
          seen.add(t.code);
          out.push({ code: t.code, name: t.name, type: t.type });
        }
      }
    }
    return out;
  }, [slipping]);

  const strong = (overview?.strongest_topics ?? []).slice(0, 2);
  const weak = (overview?.weakest_topics ?? []).slice(0, 2);
  const spotlight = overview?.spotlight ?? [];

  // Due soon = the wall's OPEN (ongoing) tasks, soonest first (real data); the
  // overview's own due_soon list is the fallback shape when the wall is empty.
  const dueSoon = useMemo(() => {
    const open = (tasks?.items ?? [])
      .filter((a) => a.status === 'ongoing' && a.end)
      .sort((a, b) => parseDT(a.end!).getTime() - parseDT(b.end!).getTime())
      .slice(0, 3)
      .map((a) => ({ title: a.title, end: fmtWhen(a.end) }));
    if (open.length) return open;
    return (overview?.due_soon ?? []).slice(0, 3).map((d) => ({
      title: String(d.title ?? d.name ?? 'Task'),
      end: String(d.end ?? d.end_time ?? d.due ?? ''),
    }));
  }, [tasks, overview]);

  const stats = [
    {
      v: `${st?.avg_mastery ?? 0}%`,
      l: 'avg mastery',
      icon: Icon.target,
      col: gradeColor(st?.avg_mastery ?? 0),
    },
    {
      v: `${st?.topics_mastered ?? 0}/${st?.total_topics ?? nTopics}`,
      l: 'topics mastered',
      icon: Icon.check,
      col: ST.success,
    },
    {
      v: st?.rank != null ? `#${st.rank}` : '—',
      l: 'rank in class',
      icon: Icon.trophy,
      col: ORANGE.solid,
    },
    { v: st?.time_spent || '0m', l: 'time on course', icon: Icon.clock, col: tone.solid },
  ];

  // "Continue where you left off" — only when the student HAS opened a card.
  const wl = overview?.where_u_left;
  const resume =
    wl && wl.deck_id != null
      ? {
          topic: wl.unit_name ?? 'Continue studying',
          unit: wl.syllabus_name ?? '',
          card: wl.card_number ?? 1,
          cards: wl.total_cards ?? 0,
        }
      : null;

  // Next class: real upcoming_classes/classes_schedule rows when the backend sends
  // them; the prototype's default copy otherwise (⚠️ MOCK, approved). Readiness is
  // the real avg mastery — the closest available signal.
  const nextClassApi = overview?.upcoming_classes?.[0];
  const nextClass = nextClassApi
    ? {
        when: String(nextClassApi.time ?? nextClassApi.start_time ?? nextClassApi.date ?? 'Soon'),
        topic: String(nextClassApi.topic ?? nextClassApi.mode ?? 'Class'),
      }
    : MOCK_NEXT_CLASS;
  const ready = st?.avg_mastery ?? 0;

  const facd = overview?.faculty_details;
  const instructorName = facd?.faculty_name?.trim() || 'Course faculty';
  const instructorRole = [facd?.role_name, facd?.department_full_name ?? facd?.department_name]
    .filter(Boolean)
    .join(' · ');
  const schedule = (overview?.classes_schedule ?? []).length
    ? (overview?.classes_schedule ?? []).map((d) => ({
        day: String(d.day ?? d.date ?? ''),
        time: String(d.time ?? d.start_time ?? ''),
        room: String(d.room ?? d.location ?? ''),
        mode: String(d.mode ?? d.class_type ?? 'Lecture'),
      }))
    : MOCK_SCHEDULE;

  // INITIAL landing fetch → screen-shaped skeleton that mirrors this Overview
  // layout (no centered spinner, no layout jump). Hero + tab bar stay visible
  // above the ScrollView. Refetches keep the rest of the UI; the error/retry path
  // surfaces via the global popup as before.
  if (ovLoading) {
    return <CourseDetailSkeleton />;
  }

  const masteryRow = (t: { name: string; mastery: number }): JSX.Element => (
    <View key={t.name} style={styles.mRow}>
      <Text style={styles.mName} numberOfLines={1}>
        {t.name}
      </Text>
      <View style={{ width: 56 }}>
        <Bar value={t.mastery} color={gradeColor(t.mastery)} height={6} track={T.surfaceAlt} />
      </View>
      <Text style={[styles.mPct, { color: gradeColor(t.mastery) }]}>{t.mastery}%</Text>
    </View>
  );

  return (
    <View style={styles.tabPad}>
      {/* Announcement — ⚠️ MOCK copy (no API), approved */}
      <View style={[styles.announce, { borderColor: `${ORANGE.solid}33` }]}>
        <View style={styles.announceIcon}>
          <Icon.bell size={14} color={ORANGE.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.rowWrap}>
            <Text style={styles.announceTitle}>{MOCK_ANNOUNCEMENT.title}</Text>
            <Text style={[styles.announceWhen, { color: ORANGE.ink }]}>
              {MOCK_ANNOUNCEMENT.when}
            </Text>
          </View>
          <Text style={styles.announceBody}>{MOCK_ANNOUNCEMENT.body}</Text>
        </View>
      </View>

      {/* Resume — rendered only once the backend has a where-you-left pointer */}
      {resume ? (
        <Touchable
          accessibilityLabel="Continue"
          onPress={openResume}
          style={[styles.resume, { borderColor: `${tone.solid}33`, backgroundColor: tone.soft }]}
        >
          <View style={[styles.resumeIcon, { backgroundColor: tone.solid }]}>
            <Icon.play size={19} color={inkOn(tone.solid)} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.resumeKicker, { color: tone.ink }]}>
              Continue where you left off
            </Text>
            <Text style={styles.resumeTopic}>{resume.topic}</Text>
            <Text style={[styles.resumeUnit, { color: tone.ink }]}>
              {[resume.unit, resume.cards ? `card ${resume.card} of ${resume.cards}` : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Icon.arrowRight size={18} color={tone.solid} />
        </Touchable>
      ) : null}

      {/* Next class */}
      <View style={styles.card}>
        <Eyebrow>Next class · {nextClass.when}</Eyebrow>
        <Text style={styles.nextTopic}>{nextClass.topic}</Text>
        <View style={styles.spread}>
          <Text style={styles.smallMuted}>Your readiness</Text>
          <Text style={[styles.smallMono, { color: gradeColor(ready) }]}>{ready}%</Text>
        </View>
        <Bar value={ready} color={gradeColor(ready)} height={7} track={T.surfaceAlt} />
        <SolidButton
          label="Prep with practice"
          tone={tone.solid}
          onPress={() => goTab('practice')}
          height={36}
          fontSize={12.5}
          style={{ marginTop: 12 }}
        />
      </View>

      {/* Due soon */}
      <View style={styles.card}>
        <View style={[styles.spread, { marginBottom: 11 }]}>
          <Eyebrow>Due soon</Eyebrow>
          <Touchable accessibilityLabel="All tasks" onPress={() => goTab('tasks')}>
            <Text style={[styles.link, { color: tone.ink }]}>All tasks →</Text>
          </Touchable>
        </View>
        {dueSoon.length === 0 ? (
          <Text style={styles.smallMutedSoft}>Nothing due — you&apos;re clear.</Text>
        ) : (
          dueSoon.map((t, i) => (
            <View key={i} style={styles.dueRow}>
              <View style={[styles.dueDot, { backgroundColor: ORANGE.solid }]} />
              <Text style={styles.dueTitle} numberOfLines={1}>
                {t.title}
              </Text>
              <Text style={styles.dueEnd}>{t.end}</Text>
            </View>
          ))
        )}
      </View>

      {/* At a glance */}
      <View style={styles.grid2}>
        {stats.map((s, i) => {
          const SI = s.icon;
          return (
            <View key={i} style={[styles.card, styles.statCard]}>
              <SI size={15} color={s.col} />
              <Text style={styles.statV}>{s.v}</Text>
              <Text style={styles.statL}>{s.l}</Text>
            </View>
          );
        })}
      </View>

      {/* Syllabus card */}
      <Touchable accessibilityLabel="Syllabus" onPress={openSyllabus} style={styles.card}>
        <View style={[styles.row, { marginBottom: 10 }]}>
          <View style={[styles.miniIcon, { backgroundColor: tone.soft }]}>
            <Icon.book size={14} color={tone.solid} />
          </View>
          <Text style={styles.cardHeadText}>Syllabus</Text>
          <Text style={styles.smallMutedSoft}>
            · {sylUnits.length} units · {nTopics} topics
          </Text>
          <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Text style={[styles.viewLink, { color: tone.ink }]}>View</Text>
            <Icon.arrowRight size={12} color={tone.solid} />
          </View>
        </View>
        <View style={[styles.spread, { marginBottom: 4 }]}>
          <Text style={styles.smallMuted}>Syllabus completed</Text>
          <Text style={[styles.smallMono, { color: tone.ink }]}>{sylPct}%</Text>
        </View>
        <Bar value={sylPct} color={tone.solid} height={7} track={T.surfaceAlt} />
        <Text style={[styles.smallMutedSoft, { marginTop: 5 }]}>
          {unitsDone} of {sylUnits.length} units complete
        </Text>
      </Touchable>

      {/* Where you're slipping */}
      {slipping.length > 0 ? (
        <View style={[styles.card, { borderColor: `${ST.warning}55` }]}>
          <View style={[styles.row, { marginBottom: 11 }]}>
            <View style={[styles.miniIcon, { backgroundColor: `${ST.warning}1f` }]}>
              <Icon.target size={14} color={ST.warning} />
            </View>
            <Text style={styles.cardHeadText}>Where you&apos;re slipping</Text>
          </View>
          <View style={{ gap: 10 }}>
            {slipping.slice(0, 3).map((f, i) => {
              const rk = reasonMeta(f.reason);
              const RI = rk.icon;
              return (
                <View key={i} style={styles.slipRow}>
                  <RI size={14} color={rk.color} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.slipTopic}>{f.topic?.name ?? ''}</Text>
                    <Text style={styles.smallMutedSoft}>{f.headline ?? ''}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          <SolidButton
            label="Start a catch-up"
            tone={tone.solid}
            leadingIcon={Icon.zap}
            onPress={() => onStartCatchup(slipTopics)}
            height={36}
            fontSize={12.5}
            style={{ marginTop: 12 }}
          />
        </View>
      ) : null}

      {/* Strongest / Needs work */}
      {strong.length > 0 || weak.length > 0 ? (
        <>
          {strong.length > 0 ? (
            <View style={styles.card}>
              <View style={[styles.row, { marginBottom: 11 }]}>
                <Icon.trend size={12} color={ST.success} />
                <Text style={[styles.miniHead, { color: ST.success }]}>STRONGEST TOPICS</Text>
              </View>
              <View style={{ gap: 10 }}>{strong.map(masteryRow)}</View>
            </View>
          ) : null}
          {weak.length > 0 ? (
            <View style={styles.card}>
              <View style={[styles.spread, { marginBottom: 11 }]}>
                <View style={styles.row}>
                  <Icon.flag size={12} color={ORANGE.solid} />
                  <Text style={[styles.miniHead, { color: ORANGE.ink }]}>NEEDS WORK</Text>
                </View>
                <Touchable accessibilityLabel="Practice" onPress={() => goTab('practice')}>
                  <Text style={[styles.link, { color: tone.ink }]}>Practice →</Text>
                </Touchable>
              </View>
              <View style={{ gap: 10 }}>{weak.map(masteryRow)}</View>
            </View>
          ) : null}
        </>
      ) : null}

      {/* Spotlight */}
      {spotlight.length > 0 ? (
        <View>
          <SubHead icon={Icon.sparkles} label="Spotlight" color={tone.solid} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {spotlight.map((s) => {
              const SI = spotlightIcon(s);
              const kind = (s.category ?? s.type ?? 'spotlight').replace(/_/g, ' ');
              const ev = s.evidence?.[0];
              return (
                <Touchable
                  key={s.id}
                  accessibilityLabel={s.title}
                  onPress={() => onSpotlightAction(s)}
                  style={[styles.card, styles.spotCard]}
                >
                  <View style={styles.row}>
                    <View style={[styles.miniIcon, { backgroundColor: tone.soft }]}>
                      <SI size={15} color={tone.solid} />
                    </View>
                    <Text
                      style={[styles.spotKind, { color: tone.ink, backgroundColor: tone.soft }]}
                    >
                      {kind}
                    </Text>
                  </View>
                  <Text style={styles.spotTitle}>{s.title}</Text>
                  <Text style={styles.spotDesc}>{s.sub ?? ''}</Text>
                  <Text style={styles.smallMutedSoft}>
                    {ev?.label && ev?.value ? `${ev.label} · ${ev.value}` : 'From faculty'}
                  </Text>
                </Touchable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Instructor & schedule (office hours + fallback schedule ⚠️ MOCK, approved) */}
      <View style={styles.card}>
        <SubHead icon={Icon.user} label="Instructor & schedule" color={tone.solid} />
        <View style={[styles.row, { marginBottom: 12 }]}>
          <Avatar initials={initialsOf(instructorName, 'Dr. ')} size={40} />
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.instrName}>{instructorName}</Text>
            <Text style={styles.smallMuted}>{instructorRole || 'Faculty'}</Text>
            <Text style={[styles.smallMonoSoft, { marginTop: 2 }]}>
              Office hours · {MOCK_OFFICE_HOURS}
            </Text>
          </View>
        </View>
        <View style={{ gap: 7 }}>
          {schedule.map((d, i) => (
            <View key={i} style={styles.schedRow}>
              <Text style={[styles.schedDay, { color: tone.ink }]}>{d.day}</Text>
              <Text style={styles.schedTime} numberOfLines={1}>
                {d.time} · {d.room}
              </Text>
              <Text
                style={[
                  styles.schedMode,
                  d.mode === 'Lab'
                    ? { color: TEAL.ink, backgroundColor: TEAL.soft }
                    : { color: tone.ink, backgroundColor: tone.soft },
                ]}
              >
                {d.mode}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

// ─────────────────────────────────── STUDY ───────────────────────────────────
const StudyTab = ({
  tone,
  subjectRef,
  study,
  studyLoading,
  sylUnits,
  resumeUnitId,
  selUnitId,
  setStudySel,
  setMaterial,
  openDeck,
}: {
  tone: Tone;
  subjectRef: SubjectRef;
  study?: { units: { unit_id: number; unit_name: string }[]; materials: CoMaterial[] };
  studyLoading?: boolean;
  sylUnits: SylUnitVM[];
  resumeUnitId: number | null;
  selUnitId: number | 'materials' | null;
  setStudySel: (s: number | 'materials') => void;
  setMaterial: (m: CoMaterial) => void;
  openDeck: (d: DeckOpen) => void;
}): JSX.Element => {
  const isMat = selUnitId === 'materials';
  const unitId = typeof selUnitId === 'number' ? selUnitId : null;
  const units = study?.units ?? [];
  const materials = useMemo(() => study?.materials ?? [], [study]);
  const unitName = units.find((u) => u.unit_id === unitId)?.unit_name ?? '';
  // Unit completion (chip check state) comes from the overview syllabus tree.
  const unitPctById = useMemo(
    () => Object.fromEntries(sylUnits.map((u) => [u.unitId, u.pct])),
    [sylUnits],
  );

  // Lazy per-unit content; the chip highlight flips instantly, the panel shows a
  // Loader while this unit streams in (CLAUDE.md tab-switch rule).
  const unitQuery = useUnitStudyContent(subjectRef, unitId);
  const content = unitQuery.data;
  const topics = useMemo(() => unitTopics(content), [content]);
  const unitPct = Math.round(content?.unit_progress?.progress_percentage ?? 0);
  const lastDeckId = content?.unit_progress?.last_opened_deck_id ?? null;

  const unitMats = useMemo(
    () => materials.filter((m) => m.type === 'unit_level' && m.unit_id === unitId),
    [materials, unitId],
  );

  const materialRow = (m: CoMaterial, compact = false): JSX.Element => {
    const MIc = materialIcon(m);
    return (
      <Touchable
        key={m.id}
        accessibilityLabel={m.name}
        onPress={() => setMaterial(m)}
        style={[styles.matRow, { borderColor: T.line }]}
      >
        <View
          style={[
            styles.matIcon,
            { backgroundColor: tone.soft, width: compact ? 32 : 34, height: compact ? 32 : 34 },
          ]}
        >
          <MIc size={compact ? 15 : 16} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.row}>
            <Text style={styles.matTitle} numberOfLines={1}>
              {m.name}
            </Text>
          </View>
          <Text style={styles.smallMonoSoft}>{materialMeta(m)}</Text>
        </View>
      </Touchable>
    );
  };

  if (studyLoading) {
    return (
      <View style={styles.tabLoading}>
        <Loader label="Loading units…" color={tone.solid} />
      </View>
    );
  }

  return (
    <View>
      {/* Unit selector */}
      <View style={styles.unitBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.unitBar}
        >
          {units.map((un, i) => {
            const on = selUnitId === un.unit_id;
            const done = (unitPctById[un.unit_id] ?? 0) === 100;
            const isCurrent = resumeUnitId === un.unit_id;
            return (
              <Touchable
                key={un.unit_id}
                accessibilityLabel={un.unit_name}
                onPress={() => setStudySel(un.unit_id)}
                style={[
                  styles.unitChip,
                  on ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
                ]}
              >
                <View
                  style={[
                    styles.unitChipNum,
                    {
                      backgroundColor: done
                        ? on
                          ? 'rgba(255,255,255,0.25)'
                          : ST.successSoft
                        : on
                          ? 'rgba(255,255,255,0.22)'
                          : T.surfaceAlt,
                    },
                  ]}
                >
                  {done ? (
                    <Icon.check size={10} color={on ? '#fff' : ST.success} />
                  ) : (
                    <Text style={[styles.unitChipNumText, { color: on ? '#fff' : T.mutedSoft }]}>
                      {i + 1}
                    </Text>
                  )}
                </View>
                <Text style={[styles.unitChipText, { color: on ? inkOn(tone.solid) : T.ink }]}>
                  {un.unit_name}
                </Text>
                {isCurrent && !on ? (
                  <View
                    style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: tone.solid }}
                  />
                ) : null}
              </Touchable>
            );
          })}
          <Touchable
            accessibilityLabel="Materials"
            onPress={() => setStudySel('materials')}
            style={[
              styles.unitChip,
              isMat ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
            ]}
          >
            <Icon.docs size={13} color={isMat ? '#fff' : T.mutedSoft} />
            <Text style={[styles.unitChipText, { color: isMat ? inkOn(tone.solid) : T.ink }]}>
              Materials {materials.length}
            </Text>
          </Touchable>
        </ScrollView>
      </View>

      <View style={styles.studyBody}>
        {isMat ? (
          <>
            <Text style={styles.studyH2}>Materials</Text>
            <Text style={[styles.smallMuted, { marginBottom: 14 }]}>
              Slides, readings, videos and links shared for this course.
            </Text>
            {materials.length === 0 ? (
              <EmptyState title="No materials yet" body="Course materials will appear here." />
            ) : (
              <View style={{ gap: 8 }}>{materials.map((m) => materialRow(m))}</View>
            )}
          </>
        ) : unitQuery.isPending ? (
          <View style={styles.tabLoading}>
            <Loader label="Loading unit…" color={tone.solid} />
          </View>
        ) : (
          <>
            <View style={[styles.row, { marginBottom: 4 }]}>
              <Text style={styles.studyH2}>{unitName}</Text>
              {resumeUnitId === unitId ? (
                <Text style={[styles.currentPill, { color: tone.ink, backgroundColor: tone.soft }]}>
                  Current
                </Text>
              ) : null}
            </View>
            <View style={[styles.row, { marginBottom: 16 }]}>
              <View style={{ flex: 1 }}>
                <Bar
                  value={unitPct}
                  color={unitPct === 100 ? ST.success : tone.solid}
                  height={7}
                  track={T.surfaceAlt}
                />
              </View>
              <Text style={styles.smallMono}>
                {unitPct}% · {topics.length} decks
              </Text>
            </View>

            {/* Faculty materials for this unit */}
            {unitMats.length ? (
              <View
                style={[
                  styles.facMats,
                  { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                ]}
              >
                <View style={[styles.row, { marginBottom: 11 }]}>
                  <View style={[styles.miniIcon, { backgroundColor: '#fff' }]}>
                    <Icon.docs size={14} color={tone.solid} />
                  </View>
                  <Text style={styles.cardHeadText}>Materials & resources</Text>
                  <Text style={[styles.fromFaculty, { color: tone.ink }]}>From faculty</Text>
                </View>
                <View style={{ gap: 8 }}>{unitMats.map((m) => materialRow(m, true))}</View>
              </View>
            ) : null}

            {/* Study decks */}
            {topics.length === 0 ? (
              <EmptyState title="No decks yet" body="Study decks for this unit will appear here." />
            ) : (
              <>
                <SubHead
                  icon={Icon.layers}
                  label="Study decks"
                  eyebrow={`${topics.length} decks`}
                  color={tone.solid}
                />
                <View style={styles.grid2}>
                  {topics.map((t, ti) => {
                    const pct = Math.round(t.topic_progress?.progress_percentage ?? 0);
                    const done = pct === 100;
                    const current =
                      !done && lastDeckId != null && t.cards.some((c) => c.deck_id === lastDeckId);
                    const cardsCount = t.topic_progress?.total_count ?? t.cards.length;
                    return (
                      <Touchable
                        key={t.topic_id}
                        accessibilityLabel={t.topic_name}
                        onPress={() =>
                          unitId != null &&
                          openDeck({
                            unitId,
                            topics,
                            index: ti,
                            startCardId: current
                              ? (t.topic_progress?.last_opened_card_id ?? null)
                              : null,
                          })
                        }
                        style={[
                          styles.deckCard,
                          { borderColor: current ? `${tone.solid}55` : T.line },
                        ]}
                      >
                        <View
                          style={[
                            styles.deckStripe,
                            {
                              backgroundColor: current
                                ? tone.solid
                                : pct > 0
                                  ? tone.solid
                                  : T.lineSoft,
                            },
                          ]}
                        />
                        <View style={styles.deckInner}>
                          <View style={styles.spread}>
                            <View style={[styles.deckIcon, { backgroundColor: tone.soft }]}>
                              <Icon.layers size={17} color={tone.solid} />
                            </View>
                            {done ? (
                              <Text
                                style={[
                                  styles.deckTag,
                                  { color: ST.success, backgroundColor: ST.successSoft },
                                ]}
                              >
                                DONE
                              </Text>
                            ) : current ? (
                              <Text
                                style={[
                                  styles.deckTag,
                                  { color: tone.ink, backgroundColor: tone.soft },
                                ]}
                              >
                                CURRENT
                              </Text>
                            ) : (
                              <Text style={styles.deckTagPlain}>Deck {ti + 1}</Text>
                            )}
                          </View>
                          <Text style={styles.deckName}>{t.topic_name}</Text>
                          <View style={{ marginTop: 'auto' }}>
                            <View style={[styles.spread, { marginBottom: pct > 0 ? 5 : 0 }]}>
                              <Text style={styles.smallMonoSoft}>{cardsCount} cards</Text>
                              {pct > 0 ? (
                                <Text style={[styles.smallMono, { color: gradeColor(pct) }]}>
                                  {pct}%
                                </Text>
                              ) : null}
                            </View>
                            {pct > 0 ? (
                              <Bar
                                value={pct}
                                color={gradeColor(pct)}
                                height={5}
                                track={T.surfaceAlt}
                              />
                            ) : null}
                          </View>
                          <View style={[styles.row, { gap: 5 }]}>
                            <Icon.play size={11} color={done ? T.muted : tone.solid} />
                            <Text style={[styles.deckCta, { color: done ? T.muted : tone.ink }]}>
                              {done ? 'Review' : current ? 'Resume' : 'Study'}
                            </Text>
                          </View>
                        </View>
                      </Touchable>
                    );
                  })}
                </View>
              </>
            )}
          </>
        )}
      </View>
    </View>
  );
};

// ─────────────────────────────────── TASKS ───────────────────────────────────
// The activity wall scoped to this subject: activity_phase drives the grouping,
// student_phase/results drive the chip, button_phase drives the action (routing
// mirrors the Activity Wall so both surfaces behave identically).
const taskChip = (a: FacultyItem): TaskChipKey => {
  if (a.buttonPhase === 'view_results' || (a.resultsReleased && a.attempted)) return 'graded';
  if (a.status === 'awaiting_results') return a.submitted || a.attempted ? 'awaiting' : 'missed';
  if (a.status === 'completed' && !a.attempted && !a.submitted) return 'missed';
  if (a.submitted) return 'submitted';
  return 'todo';
};

const TasksTab = ({
  tone,
  status,
  tasks,
  tasksLoading,
  isPlanned,
  planPick,
  setPlanPick,
  onAction,
  onPlan,
}: {
  tone: Tone;
  status: ReturnType<typeof TASK_STATUS>;
  tasks?: WallPageResult;
  tasksLoading?: boolean;
  isPlanned: (a: FacultyItem) => boolean;
  planPick: string | null;
  setPlanPick: (k: string | null) => void;
  onAction: (a: FacultyItem) => void;
  onPlan: (a: FacultyItem, label: string, picked?: Date) => void;
}): JSX.Element => {
  const items = tasks?.items ?? [];
  const groups = [
    {
      key: 'pending' as const,
      label: 'Due now',
      hint: 'open & ticking',
      col: ORANGE,
      items: items.filter((a) => a.status === 'ongoing'),
    },
    {
      key: 'upcoming' as const,
      label: 'Coming up',
      hint: 'not open yet',
      col: tone,
      items: items.filter((a) => a.status === 'upcoming'),
    },
    {
      key: 'completed' as const,
      label: 'Done',
      hint: 'submitted or graded',
      col: { ink: ST.success, soft: ST.successSoft },
      items: items.filter((a) => a.status !== 'ongoing' && a.status !== 'upcoming'),
    },
  ];

  if (tasksLoading) {
    return (
      <View style={styles.tabLoading}>
        <Loader label="Loading tasks…" color={tone.solid} />
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <View style={styles.tabPad}>
        <EmptyState
          title="No tasks yet"
          body="Everything your faculty assigns for this course shows up here."
        />
      </View>
    );
  }

  return (
    <View style={[styles.tabPad, { gap: 18 }]}>
      {groups.map((g) => {
        if (!g.items.length) return null;
        return (
          <View key={g.key}>
            <View style={[styles.row, { marginBottom: 11 }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              <Text style={[styles.groupCount, { color: g.col.ink, backgroundColor: g.col.soft }]}>
                {g.items.length}
              </Text>
              <Text style={[styles.smallMutedSoft, { marginLeft: 'auto' }]}>{g.hint}</Text>
            </View>
            <View style={{ gap: 9 }}>
              {g.items.map((a) => {
                const tm = featureMeta(a.featureId);
                const TI = tm.icon;
                const st = status[taskChip(a)];
                const key = a.id;
                const isAdded = isPlanned(a);
                const canPlan = g.key !== 'completed';
                const isPending = g.key === 'pending';
                const isUpcoming = g.key === 'upcoming';
                const actionable =
                  a.buttonPhase != null || (a.featureId === 34 && a.action === 'Open');
                const released = a.resultsReleased && a.score != null && a.marks != null;
                return (
                  <View
                    key={key}
                    style={[
                      styles.taskCard,
                      { borderColor: isPending ? `${ORANGE.solid}44` : T.line },
                    ]}
                  >
                    <View style={styles.taskTop}>
                      <View style={[styles.taskIcon, { backgroundColor: tm.tone.soft }]}>
                        <TI size={16} color={tm.tone.solid} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.rowWrap}>
                          <Text style={styles.taskTitle}>{a.title}</Text>
                          <Text
                            style={[styles.taskStatus, { color: st.fg, backgroundColor: st.bg }]}
                          >
                            {st.label}
                          </Text>
                        </View>
                        <View style={[styles.rowWrap, { marginTop: 7 }]}>
                          <Text style={styles.smallMonoSoft}>{a.type}</Text>
                          {isUpcoming && a.start ? (
                            <View style={styles.row}>
                              <Icon.play size={10} color={tone.solid} />
                              <Text style={[styles.opensText, { color: tone.ink }]}>
                                Opens {fmtWhen(a.start)}
                              </Text>
                            </View>
                          ) : null}
                          {a.end && g.key !== 'completed' ? (
                            <View
                              style={[
                                styles.dueChip,
                                isPending
                                  ? { backgroundColor: `${ST.danger}12` }
                                  : { backgroundColor: ORANGE.soft },
                              ]}
                            >
                              <Icon.clock size={11} color={isPending ? ST.danger : ORANGE.solid} />
                              <Text
                                style={[
                                  styles.dueChipText,
                                  { color: isPending ? ST.danger : ORANGE.ink },
                                ]}
                              >
                                Due {fmtWhen(a.end)}
                              </Text>
                            </View>
                          ) : null}
                          {g.key === 'completed' ? (
                            <Text style={styles.smallMonoSoft}>
                              {fmtWhen(a.end)}
                              {released ? ` · ${a.score}/${a.marks}` : ''}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {g.key === 'completed' && released ? (
                        <Text style={styles.gradedScore}>
                          {a.score}/{a.marks}
                        </Text>
                      ) : null}
                    </View>
                    <View style={[styles.row, { marginTop: 11 }]}>
                      {canPlan ? (
                        isAdded ? (
                          <View style={styles.inPlanner}>
                            <Icon.check size={12} color={ST.success} />
                            <Text style={styles.inPlannerText}>In planner</Text>
                          </View>
                        ) : (
                          <Touchable
                            accessibilityLabel="Plan it"
                            onPress={() => setPlanPick(planPick === key ? null : key)}
                            style={[
                              styles.planBtn,
                              planPick === key
                                ? { borderColor: tone.solid, backgroundColor: tone.soft }
                                : null,
                            ]}
                          >
                            <Icon.plus size={13} color={planPick === key ? tone.solid : T.muted} />
                            <Text
                              style={[
                                styles.planBtnText,
                                { color: planPick === key ? tone.ink : T.muted },
                              ]}
                            >
                              Plan it
                            </Text>
                          </Touchable>
                        )
                      ) : null}
                      {actionable ? (
                        <View style={{ marginLeft: 'auto' }}>
                          <SolidButton
                            label={a.action}
                            tone={tone.solid}
                            leadingIcon={a.featureId === 4 ? Icon.code : undefined}
                            height={34}
                            onPress={() => onAction(a)}
                          />
                        </View>
                      ) : (
                        <Text style={[styles.smallMonoSoft, { marginLeft: 'auto' }]}>
                          {isUpcoming ? 'Not open yet' : a.action}
                        </Text>
                      )}
                    </View>
                    {planPick === key && !isAdded ? (
                      <DeadlineChooser
                        onPick={(label, picked) => {
                          setPlanPick(null);
                          onPlan(a, label, picked);
                        }}
                        onCancel={() => setPlanPick(null)}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
};

// ─────────────────────────────────── PRACTICE ───────────────────────────────
// The payload no longer carries a test name/description — derive title/scope by
// matching the test's topics against the overview syllabus (web-app behaviour).
interface PracticeVM {
  id: string;
  title: string;
  scope: string;
  qCount: number;
  status: 'active' | 'completed';
  score?: number;
  correct?: number;
  total?: number;
  when: string;
}
const practiceVMs = (
  info: PracticeTestsInfo | undefined,
  overview: CourseOverview | undefined,
): PracticeVM[] => {
  if (!info) return [];
  const unitByTopic: Record<string, string> = {};
  for (const u of overview?.syllabus?.syllabus ?? []) {
    for (const sn of u.syllabus_names ?? []) {
      for (const t of sn.topics ?? []) {
        if (t.topic_code) unitByTopic[t.topic_code] = u.unit_name;
        unitByTopic[String(t.topic_id)] = u.unit_name;
      }
    }
  }
  const titleFor = (t: CoPracticeTest): { title: string; scope: string } => {
    const topics = t.topics ?? [];
    const units = new Set(
      topics
        .map((tp) => unitByTopic[tp.topic_code ?? ''] ?? unitByTopic[String(tp.topic_id ?? '')])
        .filter(Boolean),
    );
    const unitName = units.size === 1 ? [...units][0] : undefined;
    const name = t.name?.trim();
    return {
      title: name || (topics.length ? (topics[0]!.topic_name ?? 'Practice test') : 'Practice test'),
      scope: unitName ?? (topics.length ? `${topics.length} topics` : (t.test_type ?? 'Practice')),
    };
  };
  const map = (t: CoPracticeTest, completed: boolean): PracticeVM => {
    const { title, scope } = titleFor(t);
    return {
      id: String(t.id),
      title,
      scope,
      qCount: t.total_questions ?? 0,
      status: completed ? 'completed' : 'active',
      score: completed && t.performance != null ? Math.round(t.performance) : undefined,
      correct: t.correct_questions ?? undefined,
      total: t.total_questions ?? undefined,
      when: (t.created_at ?? '').slice(0, 10),
    };
  };
  return [
    ...(info.in_progress ?? []).map((t) => map(t, false)),
    ...(info.completed ?? []).map((t) => map(t, true)),
  ];
};

const PracticeTab = ({
  tone,
  practice,
  overview,
  loading,
  rank,
  onStartAdaptive,
  openLb,
}: {
  tone: Tone;
  practice?: PracticeTestsInfo;
  overview?: CourseOverview;
  loading?: boolean;
  rank: number;
  onStartAdaptive: () => void;
  openLb: () => void;
}): JSX.Element => {
  const quizzes = useMemo(() => practiceVMs(practice, overview), [practice, overview]);
  const recs = practice?.recommendations ?? [];
  return (
    <View style={[styles.tabPad, { gap: 16 }]}>
      <View
        style={[
          styles.practiceHint,
          { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
        ]}
      >
        <Icon.target size={17} color={tone.solid} />
        <Text style={styles.practiceHintText}>
          Self-paced practice — targets your weaker topics first. Scores build readiness, never your
          grade.
        </Text>
      </View>
      <SolidButton
        label="New practice test"
        tone={tone.solid}
        leadingIcon={Icon.plus}
        height={42}
        fontSize={13.5}
        onPress={onStartAdaptive}
      />

      <View>
        <SubHead
          icon={Icon.layers}
          label="Your practice tests"
          eyebrow={loading ? 'loading…' : `${quizzes.length} taken`}
          color={tone.solid}
        />
        {loading ? (
          <View style={styles.tabLoading}>
            <Loader label="Loading practice tests…" color={tone.solid} />
          </View>
        ) : quizzes.length === 0 ? (
          <EmptyState
            title="No practice tests yet"
            body="Start one to build readiness on your weaker topics."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {quizzes.map((qz) => {
              const done = qz.status === 'completed';
              const sc = done
                ? (qz.score ?? 0) >= 80
                  ? ST.success
                  : (qz.score ?? 0) >= 60
                    ? ST.warning
                    : ST.danger
                : tone.solid;
              return (
                <View key={qz.id} style={[styles.card, { gap: 10 }]}>
                  <View style={styles.row}>
                    <Text style={styles.smallMonoSoft}>
                      {qz.scope} · {qz.qCount} Qs
                    </Text>
                    <Text
                      style={[
                        styles.qzStatus,
                        {
                          marginLeft: 'auto',
                          color: done ? ST.success : tone.ink,
                          backgroundColor: done ? ST.successSoft : tone.soft,
                        },
                      ]}
                    >
                      {done ? 'Completed' : 'Active'}
                    </Text>
                  </View>
                  <Text style={styles.qzTitle}>{qz.title}</Text>
                  <Text style={styles.smallMonoSoft}>{qz.when}</Text>
                  {done ? (
                    <>
                      <View style={[styles.row, { gap: 12 }]}>
                        <Ring
                          value={qz.score ?? 0}
                          size={44}
                          stroke={5}
                          color={sc}
                          track={T.surfaceAlt}
                        >
                          <Text style={[styles.smallMonoBold, { color: sc }]}>{qz.score}%</Text>
                        </Ring>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.qzCorrect}>
                            {qz.correct}/{qz.total} correct
                          </Text>
                          <Text style={styles.smallMuted}>
                            {(qz.score ?? 0) >= 80
                              ? 'Strong'
                              : (qz.score ?? 0) >= 60
                                ? 'Keep going'
                                : 'Revisit'}
                          </Text>
                        </View>
                      </View>
                      <SolidButton
                        label="Practice again"
                        tone={tone.solid}
                        leadingIcon={Icon.refresh}
                        height={36}
                        fontSize={12.5}
                        onPress={onStartAdaptive}
                      />
                    </>
                  ) : (
                    <SolidButton
                      label="Start"
                      tone={tone.solid}
                      leadingIcon={Icon.play}
                      height={36}
                      fontSize={12.5}
                      onPress={onStartAdaptive}
                    />
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View>
        <SubHead
          icon={Icon.sparkles}
          label="Recommended for you"
          eyebrow="targets weak topics"
          color={tone.solid}
        />
        {recs.length === 0 && !loading ? (
          <EmptyState
            title="No recommendations yet"
            body="Recommendations appear as your weak topics are identified."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {recs.map((p) => (
              <Touchable
                key={p.id}
                accessibilityLabel={p.title}
                onPress={onStartAdaptive}
                style={[
                  styles.card,
                  { gap: 10, borderColor: p.focus ? `${ORANGE.solid}55` : T.line },
                ]}
              >
                <View style={styles.row}>
                  <View style={[styles.deckIcon, { backgroundColor: tone.soft }]}>
                    <Icon.target size={16} color={tone.solid} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.recTitle}>{p.title}</Text>
                    <Text style={[styles.smallMonoSoft, { textTransform: 'uppercase' }]}>
                      Quiz · {p.topic_count ?? p.topics?.length ?? 0} topics
                    </Text>
                  </View>
                  {p.focus ? (
                    <Text
                      style={[
                        styles.focusPill,
                        { color: ORANGE.ink, backgroundColor: ORANGE.soft },
                      ]}
                    >
                      Focus
                    </Text>
                  ) : null}
                </View>
                {p.reason ? <Text style={styles.smallMuted}>{p.reason}</Text> : null}
                <View>
                  <View style={[styles.spread, { marginBottom: 4 }]}>
                    <Text style={styles.smallMuted}>Weakest topic mastery</Text>
                    <Text style={[styles.smallMono, { color: gradeColor(p.weakest_mastery ?? 0) }]}>
                      {p.weakest_mastery ?? 0}%
                    </Text>
                  </View>
                  <Bar
                    value={p.weakest_mastery ?? 0}
                    color={gradeColor(p.weakest_mastery ?? 0)}
                    height={6}
                    track={T.surfaceAlt}
                  />
                </View>
                <View style={[styles.row, { gap: 5 }]}>
                  <Icon.play size={11} color={tone.solid} />
                  <Text style={[styles.deckCta, { color: tone.ink }]}>Take test</Text>
                </View>
              </Touchable>
            ))}
          </View>
        )}
      </View>

      {/* Leaderboard entry */}
      <LbEntry rank={rank} tone={tone} onPress={openLb} />
    </View>
  );
};

const LbEntry = ({
  rank,
  tone,
  onPress,
}: {
  rank: number;
  tone: Tone;
  onPress: () => void;
}): JSX.Element => {
  const [w, setW] = useState(0);
  return (
    <Touchable accessibilityLabel="Subject leaderboard" onPress={onPress} style={styles.lbEntry}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <GradientBg width={w} height={66} tone={tone} hexSize={0} id="lb-entry" />
      </View>
      <View style={styles.lbEntryIcon}>
        <Icon.trophy size={18} color="#fff" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.lbEntryTitle}>Subject leaderboard</Text>
        <Text style={styles.lbEntrySub}>
          {rank > 0 ? `You're ranked #${rank} in your section` : 'See how your section stacks up'}
        </Text>
      </View>
      <Icon.arrowRight size={18} color="#fff" />
    </Touchable>
  );
};

// ─────────────────────────────────── ANALYTICS ──────────────────────────────
const accColor = (a: number): string => (a >= 75 ? ST.success : a >= 50 ? ST.warning : ST.danger);

const AnalyticsTab = ({
  name,
  code,
  performance,
  tone,
  overview,
  practice,
  tasks,
  sylUnits,
  goTab,
  openLb,
}: {
  name: string;
  code: string | null;
  performance: number;
  tone: Tone;
  overview?: CourseOverview;
  practice?: PracticeTestsInfo;
  tasks?: WallPageResult;
  sylUnits: SylUnitVM[];
  goTab: (k: TabKey) => void;
  openLb: () => void;
}): JSX.Element => {
  const data = useMemo(() => {
    const st = overview?.stats;

    // Real graded items from the activity wall (score/marks once results release).
    const grades = (tasks?.items ?? [])
      .filter((a) => a.resultsReleased && a.score != null && a.marks != null && a.marks > 0)
      .slice(0, 5)
      .map((a) => ({ name: a.title, score: a.score!, max: a.marks! }));
    // Running average: graded items when any exist, else the getCourses performance stat.
    const totPct = grades.length
      ? Math.round((grades.reduce((s, g) => s + g.score / g.max, 0) / grades.length) * 100)
      : Math.round(performance);

    // ⚠️ MOCK (approved): attendance / participation / time-spent / leaderboard
    // points have NO backing API (the web app derives the same values client-side).
    const att = { pct: 85, present: 20, total: 24 };
    const attTrend = [82, 88, 79, 90, 84, att.pct];
    const seed = code ?? name;
    const h = seed.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const participation = {
      posts: 3 + (h % 6),
      doubts: 2 + (h % 4),
      answers: 1 + (h % 3),
      pollRate: 62 + (h % 33),
    };
    const timeWk = [2 + (h % 3), 3 + (h % 4), 2 + (h % 3), 4 + (h % 3), 2 + (h % 4), 3 + (h % 3)];
    const timeTotal = timeWk.reduce((a, b) => a + b, 0);
    const timeSplit = [
      { l: 'Lectures', v: 38 + (h % 12), col: tone.solid },
      { l: 'Practice', v: 24 + (h % 10), col: TEAL.solid },
      { l: 'Reading', v: 20 + (h % 8), col: ORANGE.solid },
      { l: 'Assignments', v: 14, col: T.mutedSoft },
    ];

    // Topic mastery — strongest + weakest merged (deduped by code), real values.
    const merged = new Map<string, { name: string; mastery: number }>();
    for (const t of [...(overview?.strongest_topics ?? []), ...(overview?.weakest_topics ?? [])])
      if (!merged.has(t.code)) merged.set(t.code, { name: t.name, mastery: t.mastery });
    const ranked = [...merged.values()].sort((a, b) => b.mastery - a.mastery);
    const weak = ranked.filter((t) => t.mastery > 0 && t.mastery < 50).reverse();
    const strong = ranked.filter((t) => t.mastery >= 75);
    const totalTopics = st?.total_topics ?? sylUnits.reduce((a, u) => a + u.topics.length, 0);
    const topicsDone = st?.topics_mastered ?? 0;
    const avgMastery = st?.avg_mastery ?? 0;
    const studiedCount = ranked.filter((t) => t.mastery > 0).length;
    const notStartedCount = Math.max(0, totalTopics - studiedCount);

    const cq = (practice?.completed ?? []).filter((q) => q.performance != null);
    const practiceAvg = cq.length
      ? Math.round(cq.reduce((s, q) => s + (q.performance ?? 0), 0) / cq.length)
      : null;

    const kpis = [
      {
        v: `${totPct}%`,
        l: 'Performance',
        s: 'running avg',
        col: gradeColor(totPct),
        ic: Icon.trend,
      },
      {
        v: `${att.pct}%`,
        l: 'Attendance',
        s: `${att.present}/${att.total} classes`,
        col: att.pct >= 75 ? ST.success : ST.danger,
        ic: Icon.users,
      },
      {
        v: practiceAvg != null ? `${practiceAvg}%` : '—',
        l: 'Practice',
        s: `${cq.length} tests`,
        col: practiceAvg != null ? accColor(practiceAvg) : T.mutedSoft,
        ic: Icon.target,
      },
      {
        v: `${topicsDone}/${totalTopics}`,
        l: 'Reading',
        s: `${avgMastery}% mastery`,
        col: tone.solid,
        ic: Icon.book,
      },
      {
        v: `${participation.posts + participation.answers}`,
        l: 'Participation',
        s: `${participation.doubts} doubts`,
        col: TEAL.solid,
        ic: Icon.bell,
      },
    ];
    const hasPending = (tasks?.items ?? []).some((a) => a.status === 'ongoing');
    const swoc: Record<string, string[]> = {
      S: [
        strong[0] && `Strong grasp of ${strong[0].name}`,
        att.pct >= 85 && `High attendance — ${att.pct}%`,
        practiceAvg != null && practiceAvg >= 80 && `Practice averaging ${practiceAvg}%`,
        totPct >= 75 && `Solid exam scores (${totPct}%)`,
      ].filter(Boolean) as string[],
      W: [
        weak[0] && `${weak[0].name} is shaky (${weak[0].mastery}%)`,
        practiceAvg != null && practiceAvg < 60 && `Practice accuracy low (${practiceAvg}%)`,
        att.pct < 75 && `Attendance below 75%`,
        avgMastery < 50 && `Overall mastery still building`,
      ].filter(Boolean) as string[],
      O: [
        notStartedCount > 0 &&
          `${notStartedCount} topic${notStartedCount > 1 ? 's' : ''} not started yet`,
        weak[0] && `Targeted practice can lift weak topics fast`,
        `Stay ahead on upcoming units before finals`,
      ].filter(Boolean) as string[],
      C: [
        att.pct < 82 && `Hold attendance above 75%`,
        hasPending && `Pending tasks competing for time`,
        `Higher-order questions in finals`,
      ].filter(Boolean) as string[],
    };
    const myRank = st?.rank || 6;
    const LB_NAMES = [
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
    ];
    const lbTop = [1, 2, 3, 4, 5].map((r) => ({
      rank: r,
      name: LB_NAMES[(h + r) % LB_NAMES.length]!,
      pts: 980 - r * 35 - (h % 12),
      me: false,
    }));
    const lbMe = {
      rank: myRank,
      name: 'You',
      pts: 980 - myRank * 30 - (h % 9),
      me: true,
    };
    const lbRows = lbTop.some((t) => t.rank === myRank)
      ? lbTop.map((t) => (t.rank === myRank ? lbMe : t))
      : [...lbTop, lbMe];
    return {
      totPct,
      grades,
      att,
      attTrend,
      ranked,
      weak,
      notStartedCount,
      studiedCount,
      cq,
      practiceAvg,
      participation,
      timeWk,
      timeTotal,
      timeSplit,
      kpis,
      swoc,
      myRank,
      lbRows,
    };
  }, [overview, practice, tasks, sylUnits, performance, code, name, tone]);

  const SW = [
    { k: 'S', label: 'Strengths', col: ST.success, soft: ST.successSoft, ic: Icon.trophy },
    { k: 'W', label: 'Weaknesses', col: ST.danger, soft: ST.dangerSoft, ic: Icon.flame },
    { k: 'O', label: 'Opportunities', col: TEAL.solid, soft: TEAL.soft, ic: Icon.target },
    { k: 'C', label: 'Challenges', col: ORANGE.solid, soft: ORANGE.soft, ic: Icon.flag },
  ];
  const medal = (r: number): string | null =>
    r === 1 ? '#E0A100' : r === 2 ? '#9AA0A6' : r === 3 ? '#B06A2C' : null;
  const maxTime = Math.max(...data.timeWk);

  return (
    <View style={[styles.tabPad, { gap: 14 }]}>
      {/* KPIs */}
      <View style={styles.grid2}>
        {data.kpis.map((k, i) => {
          const KI = k.ic;
          return (
            <View
              key={i}
              style={[styles.card, styles.statCard, i === 4 ? { width: '100%' } : null]}
            >
              <View style={styles.row}>
                <KI size={14} color={k.col} />
                <Text style={styles.kpiLabel}>{k.l}</Text>
              </View>
              <View style={[styles.row, { alignItems: 'baseline', gap: 8 }]}>
                <Text style={[styles.kpiValue, { color: k.col }]}>{k.v}</Text>
                <Text style={styles.smallMutedSoft}>{k.s}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Performance */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.trend}
          label="Performance"
          eyebrow="exams & assessments"
          color={tone.solid}
        />
        <View style={[styles.row, { gap: 13, marginBottom: 13 }]}>
          <Ring
            value={data.totPct}
            size={52}
            stroke={6}
            color={gradeColor(data.totPct)}
            track={T.surfaceAlt}
          >
            <Text style={[styles.smallMonoBold, { color: gradeColor(data.totPct) }]}>
              {data.totPct}%
            </Text>
          </Ring>
          <View>
            <Text style={styles.instrName}>Running average</Text>
            <Text style={styles.smallMuted}>Across {data.grades.length} graded items</Text>
          </View>
        </View>
        <View style={{ gap: 10 }}>
          {data.grades.map((g, i) => {
            const pct = Math.round((g.score / g.max) * 100);
            return (
              <View key={i}>
                <View style={[styles.row, { marginBottom: 5 }]}>
                  <Text style={[styles.gradeName, { flex: 1 }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={[styles.gradeScore, { color: gradeColor(pct) }]}>
                    {g.score}/{g.max}
                  </Text>
                </View>
                <Bar value={pct} color={gradeColor(pct)} height={6} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </View>

      {/* Attendance */}
      <View style={styles.card}>
        <SubHead icon={Icon.users} label="Attendance" eyebrow="presence" color={tone.solid} />
        <View style={[styles.row, { gap: 13, marginBottom: 14 }]}>
          <Ring
            value={data.att.pct}
            size={52}
            stroke={6}
            color={data.att.pct >= 75 ? ST.success : ST.danger}
            track={T.surfaceAlt}
          >
            <Text
              style={[styles.smallMonoBold, { color: data.att.pct >= 75 ? ST.success : ST.danger }]}
            >
              {data.att.pct}%
            </Text>
          </Ring>
          <View>
            <Text style={styles.instrName}>
              {data.att.present} of {data.att.total} classes
            </Text>
            <Text style={[styles.smallMuted, data.att.pct < 75 ? { color: ST.danger } : null]}>
              {data.att.pct >= 75 ? 'Above the 75% line' : 'Below the 75% requirement'}
            </Text>
          </View>
        </View>
        <Text style={styles.chartLabel}>WEEKLY TREND</Text>
        <View style={styles.chart}>
          {data.attTrend.map((v, i) => (
            <View key={i} style={styles.chartCol}>
              <View
                style={[
                  styles.chartBar,
                  {
                    height: v * 0.42,
                    backgroundColor: i === data.attTrend.length - 1 ? tone.solid : tone.soft,
                  },
                ]}
              />
              <Text style={styles.chartTick}>W{i + 1}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Topic analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.target}
          label="Topic analysis"
          eyebrow={`${data.studiedCount} studied · ${data.notStartedCount} not started`}
          color={tone.solid}
        />
        <View style={{ gap: 10 }}>
          {data.ranked.slice(0, 6).map((t) => (
            <View key={t.name}>
              <View style={[styles.spread, { marginBottom: 4 }]}>
                <Text
                  style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                  numberOfLines={1}
                >
                  {t.name}
                </Text>
                <Text style={[styles.smallMono, { color: accColor(t.mastery) }]}>{t.mastery}%</Text>
              </View>
              <Bar value={t.mastery} color={accColor(t.mastery)} height={6} track={T.surfaceAlt} />
            </View>
          ))}
        </View>
        {data.weak[0] ? (
          <Text style={styles.weakNote}>
            Weakest:{' '}
            <Text style={{ color: T.ink, fontFamily: FONTS.sansBold }}>{data.weak[0].name}</Text> —
            a focused practice test would lift this fastest.
          </Text>
        ) : null}
      </View>

      {/* Unit analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.layers}
          label="Unit analysis"
          eyebrow={`${sylUnits.filter((u) => u.pct === 100).length}/${sylUnits.length} complete`}
          color={tone.solid}
        />
        <View style={{ gap: 11 }}>
          {sylUnits.map((u, i) => {
            const cc = u.pct === 100 ? ST.success : u.pct > 0 ? tone.solid : T.mutedSoft;
            return (
              <View key={i}>
                <View style={[styles.spread, { marginBottom: 4 }]}>
                  <Text
                    style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                    numberOfLines={1}
                  >
                    {u.name}
                    {u.current ? '  •  NOW' : ''}
                  </Text>
                  <Text style={[styles.smallMono, { color: cc }]}>{u.pct}%</Text>
                </View>
                <Bar value={u.pct} color={cc} height={6} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </View>

      {/* Practice */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.zap}
          label="Practice"
          eyebrow="self-paced readiness"
          color={tone.solid}
        />
        {data.practiceAvg != null ? (
          <View style={[styles.row, { gap: 13, marginBottom: 13 }]}>
            <Ring
              value={data.practiceAvg}
              size={52}
              stroke={6}
              color={accColor(data.practiceAvg)}
              track={T.surfaceAlt}
            >
              <Text style={[styles.smallMonoBold, { color: accColor(data.practiceAvg) }]}>
                {data.practiceAvg}%
              </Text>
            </Ring>
            <View>
              <Text style={styles.instrName}>
                {data.cq.length} test{data.cq.length !== 1 ? 's' : ''} completed
              </Text>
              <Text style={styles.smallMuted}>Average accuracy across attempts</Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.smallMuted, { marginBottom: 13 }]}>
            No completed practice tests yet — a few sets will sharpen your weak topics.
          </Text>
        )}
        <SolidButton
          label="New practice test"
          tone={tone.solid}
          leadingIcon={Icon.plus}
          height={38}
          fontSize={13}
          onPress={() => {
            showToast('Opening practice');
            goTab('practice');
          }}
        />
      </View>

      {/* Time spent */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.clock}
          label="Time spent"
          eyebrow={`${data.timeTotal} hrs · last 6 weeks`}
          color={tone.solid}
        />
        <View style={[styles.chart, { height: 58, marginBottom: 13 }]}>
          {data.timeWk.map((v, i) => (
            <View key={i} style={styles.chartCol}>
              <View
                style={[
                  styles.chartBar,
                  {
                    height: (v / maxTime) * 46,
                    backgroundColor: i === data.timeWk.length - 1 ? tone.solid : tone.soft,
                    maxWidth: 24,
                  },
                ]}
              />
              <Text style={styles.chartTick}>W{i + 1}</Text>
            </View>
          ))}
        </View>
        <View style={styles.splitBar}>
          {data.timeSplit.map((s, i) => (
            <View key={i} style={{ flex: s.v, backgroundColor: s.col }} />
          ))}
        </View>
        <View style={styles.splitLegend}>
          {data.timeSplit.map((s, i) => (
            <View key={i} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: s.col }]} />
              <Text style={styles.legendText}>{s.l}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Participation */}
      <View style={styles.card}>
        <SubHead icon={Icon.bell} label="Participation" eyebrow="engagement" color={tone.solid} />
        <View style={styles.grid2}>
          {[
            { v: data.participation.posts, l: 'Discussion posts', ic: Icon.edit },
            { v: data.participation.doubts, l: 'Doubts asked', ic: Icon.bulb },
            { v: data.participation.answers, l: 'Peer answers', ic: Icon.users },
            { v: `${data.participation.pollRate}%`, l: 'Poll response', ic: Icon.check },
          ].map((m, i) => {
            const MI = m.ic;
            return (
              <View key={i} style={styles.partCell}>
                <MI size={14} color={tone.solid} />
                <Text style={styles.partValue}>{m.v}</Text>
                <Text style={styles.partLabel}>{m.l}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Class leaderboard */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.trophy}
          label="Class leaderboard"
          eyebrow={`you're #${data.myRank} of 24`}
          color={tone.solid}
        />
        <View style={{ gap: 6 }}>
          {data.lbRows.map((r, i) => {
            const md = medal(r.rank);
            return (
              <View
                key={i}
                style={[
                  styles.lbRow,
                  {
                    backgroundColor: r.me ? tone.soft : T.surfaceAlt,
                    borderColor: r.me ? `${tone.solid}55` : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.lbRank, { color: md ?? (r.me ? tone.ink : T.muted) }]}>
                  {r.rank}
                </Text>
                <Avatar
                  initials={r.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')}
                  size={27}
                />
                <Text
                  style={[styles.lbName, { fontFamily: r.me ? FONTS.sansBold : FONTS.sansMedium }]}
                  numberOfLines={1}
                >
                  {r.name}
                </Text>
                {md ? <Icon.trophy size={12} color={md} /> : null}
                <Text style={[styles.lbPts, { color: r.me ? tone.ink : T.muted }]}>
                  {r.pts} pts
                </Text>
              </View>
            );
          })}
        </View>
        <Touchable
          accessibilityLabel="View full leaderboard"
          onPress={openLb}
          style={styles.lbViewBtn}
        >
          <Text style={[styles.lbViewText, { color: tone.ink }]}>View full leaderboard</Text>
          <Icon.arrowRight size={13} color={tone.solid} />
        </Touchable>
        <Text style={[styles.smallMutedSoft, { marginTop: 9 }]}>
          Points come from practice, decks studied and attendance in this subject.
        </Text>
      </View>

      {/* SWOC */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.layers}
          label="SWOC analysis"
          eyebrow="strengths · weaknesses · opportunities · challenges"
          color={tone.solid}
        />
        <View style={styles.swocGrid}>
          {SW.map((qd) => {
            const items = data.swoc[qd.k] ?? [];
            const QI = qd.ic;
            return (
              <View key={qd.k} style={styles.swocCell}>
                <View
                  style={[
                    styles.swocHead,
                    { backgroundColor: qd.soft, borderBottomColor: `${qd.col}22` },
                  ]}
                >
                  <View style={styles.swocHeadIcon}>
                    <QI size={12} color={qd.col} />
                  </View>
                  <Text style={styles.swocLabel}>{qd.label}</Text>
                  <Text style={[styles.swocCount, { color: qd.col }]}>{items.length || ''}</Text>
                </View>
                <View style={styles.swocBody}>
                  {items.length ? (
                    items.slice(0, 3).map((it, i) => (
                      <View key={i} style={styles.swocItem}>
                        <View style={[styles.swocDot, { backgroundColor: qd.col }]} />
                        <Text style={styles.swocText}>{it}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.smallMutedSoft}>Nothing notable yet.</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Course outcomes — real COs; the API has no attainment %, so no bars */}
      {(overview?.course_outcomes ?? []).length > 0 ? (
        <View style={styles.card}>
          <SubHead
            icon={Icon.grad}
            label="Course outcomes"
            eyebrow="what you'll be able to do"
            color={tone.solid}
          />
          <View style={{ gap: 12 }}>
            {(overview?.course_outcomes ?? []).map((o) => (
              <View key={o.id}>
                <View style={styles.coRow}>
                  <Text style={[styles.coCode, { color: tone.ink, backgroundColor: tone.soft }]}>
                    CO{o.id}
                  </Text>
                  <Text style={styles.coText}>{o.title}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tabPad: { paddingHorizontal: 14, paddingVertical: 14, paddingBottom: 30, gap: 14 },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  // hero
  hero: { paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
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
  heroAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: { fontFamily: FONTS.monoBold, fontSize: 15, color: '#fff' },
  heroCode: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.9)',
  },
  heroName: { fontSize: 18, fontFamily: FONTS.sansBold, color: '#fff', lineHeight: 21 },
  heroRing: { fontSize: 11.5, fontFamily: FONTS.monoBold, color: '#fff' },
  // tabs
  tabBarWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.line },
  tabBar: { paddingHorizontal: 8 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 13 },
  tabBadge: {
    backgroundColor: ORANGE.solid,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tabBadgeText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: inkOn(ORANGE.solid) },
  // shared text
  eyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardHeadText: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  miniIcon: {
    width: 27,
    height: 27,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallMuted: { fontSize: 11.5, color: T.muted },
  smallMutedSoft: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono },
  smallMono: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  smallMonoBold: { fontSize: 11, fontFamily: FONTS.monoBold },
  smallMonoSoft: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  link: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  viewLink: { fontSize: 11, fontFamily: FONTS.sansSemibold },
  miniHead: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  // announce
  announce: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: ORANGE.soft,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  announceIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  announceTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  announceWhen: { fontSize: 10.5, fontFamily: FONTS.mono },
  announceBody: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 3 },
  // resume
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  resumeIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeKicker: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  resumeTopic: {
    fontSize: 14.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 2,
    lineHeight: 18,
  },
  resumeUnit: { fontSize: 11.5, marginTop: 1 },
  nextTopic: {
    fontSize: 14,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    marginTop: 8,
    marginBottom: 10,
  },
  // due
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  dueDot: { width: 7, height: 7, borderRadius: 4 },
  dueTitle: { flex: 1, fontSize: 12.5, color: T.ink },
  dueEnd: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: ST.danger },
  // stats grid
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '47.5%', paddingVertical: 12, paddingHorizontal: 13 },
  statV: { fontSize: 18, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 6 },
  statL: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // slipping
  slipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  slipTopic: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  // mastery rows
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mName: { flex: 1, fontSize: 12, color: T.ink },
  mPct: { fontSize: 11, fontFamily: FONTS.monoBold, minWidth: 32, textAlign: 'right' },
  // spotlight
  spotCard: { width: 240, gap: 8 },
  spotKind: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  spotTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  spotDesc: { fontSize: 11.5, color: T.muted, lineHeight: 17 },
  // instructor
  instrName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  smallMonoSoftAlt: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  schedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
  },
  schedDay: { width: 38, fontFamily: FONTS.monoBold, fontSize: 11.5 },
  schedTime: { flex: 1, fontSize: 12, color: T.ink },
  schedMode: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  // study
  unitBarWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  unitBar: { gap: 7, paddingVertical: 12, paddingHorizontal: 14 },
  unitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  unitChipNum: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitChipNumText: { fontSize: 9, fontFamily: FONTS.monoBold },
  unitChipText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  studyBody: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 30 },
  studyH2: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink, ...serifBold(T.ink) },
  currentPill: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  facMats: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  fromFaculty: {
    marginLeft: 'auto',
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    backgroundColor: '#fff',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  matRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 12,
  },
  matIcon: { borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  matTitle: { fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.ink, flexShrink: 1 },
  newPill: {
    fontSize: 8,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: '#fff',
    backgroundColor: ST.danger,
    paddingVertical: 1,
    paddingHorizontal: 5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  deckCard: { width: '47.5%', borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  deckStripe: { height: 4 },
  deckInner: { paddingVertical: 12, paddingHorizontal: 12, gap: 9, flex: 1 },
  deckIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckTag: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  deckTagPlain: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  deckName: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  deckCta: { fontSize: 11.5, fontFamily: FONTS.sansBold },
  // tasks
  groupLabel: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  groupCount: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  taskCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  taskTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  taskIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  taskStatus: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  opensText: { fontSize: 11, fontFamily: FONTS.monoBold },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  dueChipText: { fontSize: 11, fontFamily: FONTS.monoBold },
  gradedScore: { fontFamily: FONTS.monoBold, fontSize: 14, color: ST.success },
  inPlanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ST.successSoft,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 9,
  },
  inPlannerText: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.success },
  planBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  planBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  // practice
  practiceHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  practiceHintText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 18 },
  qzStatus: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  qzTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 18 },
  qzCorrect: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  recTitle: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 16 },
  focusPill: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  lbEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    overflow: 'hidden',
  },
  lbEntryIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lbEntryTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: '#fff' },
  lbEntrySub: { fontSize: 11, color: 'rgba(255,255,255,0.9)' },
  // analytics
  kpiLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  kpiValue: { fontSize: 22, fontFamily: FONTS.monoBold, marginTop: 5, letterSpacing: -0.5 },
  gradeName: { fontSize: 12.5, color: T.ink },
  gradeScore: { fontSize: 11.5, fontFamily: FONTS.monoBold, minWidth: 48, textAlign: 'right' },
  chartLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: 50 },
  chartCol: { flex: 1, alignItems: 'center', gap: 4 },
  chartBar: { width: '100%', maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartTick: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  weakNote: {
    marginTop: 12,
    fontSize: 11.5,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    lineHeight: 18,
  },
  splitBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 9,
  },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 10, fontFamily: FONTS.mono, color: T.muted },
  partCell: {
    width: '47.5%',
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  partValue: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 5 },
  partLabel: { fontSize: 10, color: T.mutedSoft, marginTop: 1 },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  lbRank: { width: 22, textAlign: 'center', fontFamily: FONTS.monoBold, fontSize: 13 },
  lbName: { flex: 1, fontSize: 12.5, color: T.ink },
  lbPts: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  lbViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  lbViewText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  swocGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  swocCell: {
    width: '47.5%',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    overflow: 'hidden',
  },
  swocHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  swocHeadIcon: {
    width: 21,
    height: 21,
    borderRadius: 6,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swocLabel: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink },
  swocCount: { marginLeft: 'auto', fontSize: 9.5, fontFamily: FONTS.monoBold },
  swocBody: { paddingVertical: 9, paddingHorizontal: 11 },
  swocItem: { flexDirection: 'row', gap: 7, marginBottom: 7 },
  swocDot: { width: 5, height: 5, borderRadius: 3, marginTop: 5 },
  swocText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
  coRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  coCode: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  coText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
});
