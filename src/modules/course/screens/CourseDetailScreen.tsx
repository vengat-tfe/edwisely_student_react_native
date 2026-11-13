// Course detail — 1:1 with the prototype's CourseDetailPage. Hero + 5 tabs
// (Overview / Study / Tasks / Practice / Analytics) + material/deck/leaderboard/
// syllabus sheets. Transcribed from the prototype's inline styles.
// Data: getCourseOverview / getStudyContent / getUnitStudyContent / getPracticeTestsInfo
// + the activity wall scoped to this subject (Tasks). Cards without any backing API
// keep the prototype's derived/mock values (approved) — marked ⚠️ MOCK below.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { EmptyState, Loader, Skeleton, Touchable } from '@core/components';
import { useFeature } from '@core/hooks';
import { storage } from '@core/storage';
import { ensureOnline, hideLoader, showAlert, showLoader, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { markSeenResults, type FacultyItem } from '@modules/activitywall';
import { catchupApi, catchupKeys } from '@modules/catchup';

import {
  Avatar,
  Bar,
  CourseDetailSkeleton,
  DeckViewer,
  GhostButton,
  GradientBg,
  Icon,
  LeaderboardSheet,
  MaterialViewer,
  PPTDeckViewer,
  PracticePlayer,
  PracticeTrendChart,
  Ring,
  SimulationViewer,
  SolidButton,
  SubHead,
  SyllabusDrawer,
  TopicsSheet,
} from '../components';
import type { IconProps } from '../Icons';
import { featureMeta, reasonMeta, spotlightIcon, TASK_STATUS, type TaskChipKey } from '../uiMaps';
import {
  COURSE_TONES,
  fmtPct,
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
  type CourseTasksPage,
  useCourseAnalytics,
  useCourseOverview,
  useCourseTasks,
  usePracticeTests,
  useStudyContent,
  useTrackCardProgress,
  useUnitStudyContent,
} from '../hooks/useCourseOverview';
import { useSelfLearnSummary } from '../hooks/useSelfLearn';
import { SLOverviewCard, SLStudyBanner } from '../components/SLEntryCards';
import type { SLSummary } from '../selflearn/types';
import type {
  AdaptiveTopic,
  AnSwocItem,
  AnUnit,
  CoMaterial,
  CoOutcome,
  CoSimulation,
  CoPracticeTest,
  CoSpotlight,
  CoTopicRef,
  CourseAnalytics,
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
// Whole-day difference between two dates (ignores time-of-day).
const dayDiff = (a: Date, b: Date): number => {
  const d0 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const d1 = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((d0.getTime() - d1.getTime()) / 86400000);
};
const fmtWhen = (s: string | null): string => {
  if (!s) return '';
  const d = parseDT(s);
  if (isNaN(d.getTime())) return '';
  // SGC-39: a due/open date within a day of now reads clearer as "Today"/"Tomorrow"/
  // "Yesterday" than "Jul 10"; keep the exact time. Farther out → the "MMM D" date.
  const diff = dayDiff(d, new Date());
  const day =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Tomorrow'
        : diff === -1
          ? 'Yesterday'
          : d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  return `${day} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

// "28 Jul 2026" — the practice-test date format used by the web.
const fmtDMY = (s: string | null | undefined): string => {
  if (!s) return '';
  const d = parseDT(s);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** All decks of a unit — ONE per syllabus_name (matches web), not one per topic. The backend's
 * own UnitSyllabus already models this: last_opened_deck_id/last_opened_card_id live at the
 * syllabus level, not per-topic, because a syllabus_name can bundle SEVERAL topics into one deck
 * (e.g. "General Trees: insertion - deletion - conversion of general to binary tree" bundles 4
 * topics). Flattening those topics into separate decks (the old behavior) both inflated the deck
 * count vs web and rendered several cards with the identical title/CURRENT tag. Merge each
 * syllabus's topics' cards + progress into one deck instead. */
const unitTopics = (unit: UnitStudyContent | undefined): (UnitTopic & { syllabusName: string })[] =>
  (unit?.syllabuses ?? []).map((s) => {
    const subTopics = s.topics ?? [];
    const first = subTopics[0];
    // Sort each sub-topic's own cards first, THEN concatenate — and re-number `order` globally
    // across the merge. DeckViewer's own orderedCards() re-sorts by `order`, and if that field is
    // per-topic-local (each sub-topic's cards independently numbered 1,2,3…), sorting the raw
    // merged array by it would interleave sub-topics instead of keeping each one's cards in a
    // contiguous run. A large per-topic offset guarantees the merge order survives regardless.
    // Simulations are listed once, course-wide (the Simulations panel), not inside the
    // study decks — the same split the web made.
    const cards = subTopics.flatMap((t, ti) =>
      [...(t.cards ?? [])]
        .filter((c) => c.is_simulation !== 1)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((c, ci) => ({ ...c, order: ti * 100000 + ci })),
    );
    const viewed = subTopics.reduce((sum, t) => sum + (t.topic_progress?.viewed_count ?? 0), 0);
    const total = subTopics.reduce((sum, t) => sum + (t.topic_progress?.total_count ?? 0), 0);
    return {
      topic_id: first?.topic_id ?? 0,
      topic_type: first?.topic_type ?? '',
      topic_code: first?.topic_code ?? '',
      topic_name: first?.topic_name ?? s.syllabus_name,
      syllabusName: s.syllabus_name,
      cards,
      topic_progress: {
        viewed_count: viewed,
        total_count: total,
        progress_percentage: total > 0 ? Math.round((viewed / total) * 100) : 0,
        last_opened_deck_id: s.last_opened_deck_id ?? null,
        last_opened_card_id: s.last_opened_card_id ?? null,
      },
    };
  });

/** The deck (topic) index inside `topics` that contains `deckId`, else -1. */
const deckIndexOf = (topics: UnitTopic[], deckId: number | null | undefined): number =>
  deckId == null ? -1 : topics.findIndex((t) => t.cards.some((c) => c.deck_id === deckId));

const isActiveSimulation = (v: CoSimulation['active_status']): boolean =>
  v == null || v === 1 || v === '1' || v === true || String(v).toLowerCase() === 'active';

/** What the Study tab shows: a unit (its id), or the Materials / Simulations panel. */
type StudySel = number | 'materials' | 'simulations';

// ── API → view-model helpers ──
const isDeck = (m: CoMaterial): boolean => m.type === 'ppt_deck';
const materialIcon = (m: CoMaterial): ComponentType<IconProps> => {
  if (isDeck(m)) return Icon.layers;
  const ft = (m.file_type ?? '').toLowerCase();
  if (ft.includes('video') || ft === 'mp4' || ft === 'mov' || ft === 'webm') return Icon.play;
  if (ft === 'pdf') return Icon.book;
  return Icon.docs;
};
const materialMeta = (m: CoMaterial): string =>
  isDeck(m)
    ? // Shared PPT Engine deck — web: "Presentation · 12 slides · added by <faculty>".
      [
        'PRESENTATION',
        m.slide_count != null ? `${m.slide_count} SLIDES` : null,
        m.faculty_name?.trim() ? `ADDED BY ${m.faculty_name.trim().toUpperCase()}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : [
        (m.file_type ?? 'file').toUpperCase(),
        m.readtime ? `${m.readtime} min` : null,
        m.faculty_name?.trim() || null,
      ]
        .filter(Boolean)
        .join(' · ');

// The syllabus tree mapped for the drawer + overview syllabus card. "Topics" in the
// UI = the syllabus_names entries (matches the web app's unit topic lists).
const syllabusUnits = (
  overview: CourseOverview | undefined,
  analyticsUnits?: AnUnit[],
): SylUnitVM[] => {
  const wl = overview?.where_u_left;
  // The "NOW"/current unit is the unit the STUDENT is in — the one containing `where_u_left`.
  // The backend `unit_analysis.now` flag is intentionally NOT used anywhere for the current
  // unit, so Study, Syllabus and Analytics all agree on the same unit (MOB_015). `analyticsUnits`
  // is still used below for per-unit completion %, just not for "current".
  return (overview?.syllabus?.syllabus ?? []).map((u) => {
    // Reading completion comes from getCourseAnalytics' unit_analysis (decks_read /
    // decks_total) — getCourseOverview's own `course_completion` stays 0 even after
    // decks are read (backend gap), so the syllabus card & drawer showed 0% while
    // Analytics correctly showed e.g. Unit II 100% (SGC-25 / SGC-27). Fall back to
    // course_completion only until analytics loads.
    const au = analyticsUnits?.find((a) => a.unit_id === u.unit_id);
    const pct = Math.round(au?.completion ?? u.course_completion ?? 0);
    return {
      unitId: u.unit_id,
      name: u.unit_name,
      pct,
      current: wl?.unit_id != null && wl.unit_id === u.unit_id,
      topics: (u.syllabus_names ?? []).map((sn) => ({
        name: sn.syllabus_name,
        // A fully-read unit means all its topics/decks are read — mark them done even
        // though the backend's per-topic `completion` is still 0 (same gap).
        done: pct >= 100 || (sn.completion ?? 0) >= 100,
        current: wl?.syllabus_name != null && wl.syllabus_name === sn.syllabus_name,
      })),
    };
  });
};

/** Deck-viewer launch payload — a unit's decks + which deck/card to open. */
interface DeckOpen {
  unitId: number;
  topics: (UnitTopic & { syllabusName: string })[];
  index: number;
  startCardId?: number | null;
}

type RootNav =
  | {
      navigate: (name: string, params?: unknown) => void;
      push: (name: string, params?: unknown) => void;
    }
  | undefined;

export const CourseDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<CourseStackParamList, 'CourseDetail'>>();
  const params = route.params;
  const qc = useQueryClient();
  const profile = useSelector(selectAuthProfile);

  // Prefer the full faculty list; fall back to the single id for entry points (Outcomes,
  // Catchup, deep links) that only ever resolve one account.
  const accountKey = params.accountIds?.join(',') ?? '';
  const ref = useMemo<SubjectRef>(
    () => ({
      csmId: params.csmId,
      sectionId: params.sectionId,
      accountIds: params.accountIds?.length
        ? params.accountIds
        : params.accountId
          ? [params.accountId]
          : [],
    }),
    // accountKey (not the array) so a fresh-but-equal params array doesn't rebuild the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.csmId, params.sectionId, accountKey, params.accountId],
  );
  const csmId = params.csmId;
  const tone: Tone = COURSE_TONES[(params.toneIndex ?? 0) % COURSE_TONES.length] ?? ORANGE;
  const status = TASK_STATUS(tone);

  const [tab, setTab] = useState<TabKey>('overview');

  // Server state. Overview drives the landing skeleton; tasks feeds the Tasks-tab badge (eager).
  // Study/Practice are LAZY — fetched only when their tab is open, so the landing calls just
  // getCourseOverview (matching web). Errors surface via the global popup (no inline handling).
  const { data: overview, isLoading: ovLoading } = useCourseOverview(ref);
  const { data: study, isLoading: studyLoading } = useStudyContent(ref, tab === 'study');
  const { data: practice, isLoading: practiceLoading } = usePracticeTests(ref, tab === 'practice');
  // Tasks search — server-side (search_text on getActivityWall), matching the standalone
  // Activity Wall/web, not a client-side filter over whatever page happened to be loaded.
  const [taskSearch, setTaskSearch] = useState('');
  const [taskSearchDebounced, setTaskSearchDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTaskSearchDebounced(taskSearch.trim()), 350);
    return () => clearTimeout(t);
  }, [taskSearch]);
  const tasksQuery = useCourseTasks(csmId, profile?.semester, taskSearchDebounced);
  const trackCard = useTrackCardProgress();
  // Self-learning entry cards (Overview + Study) from GET /pl/getPath?view=summary — shown only
  // when the course has a published path with modules; hidden while loading or on error (web).
  const selfLearnQ = useSelfLearnSummary(csmId);
  const slSummary =
    selfLearnQ.data?.has_path && (selfLearnQ.data.parts_total ?? 0) > 0
      ? selfLearnQ.data
      : undefined;
  const stackNav = useNavigation<NativeStackNavigationProp<CourseStackParamList>>();
  const openSelfLearn = useCallback(
    () =>
      stackNav.navigate('SelfLearn', {
        csmId,
        sectionId: params.sectionId,
        accountIds: ref.accountIds,
        name: params.name,
        code: params.code,
        toneIndex: params.toneIndex,
      }),
    [stackNav, csmId, params.sectionId, ref.accountIds, params.name, params.code, params.toneIndex],
  );

  // Auto-load the next page of tasks near the bottom of the shared tab ScrollView —
  // replaces a "Load more tasks" button (matches web's infinite-scroll behaviour).
  const { hasNextPage: tasksHasNextPage, isFetchingNextPage: tasksFetchingNextPage } = tasksQuery;
  const onTabScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (tab !== 'tasks' || !tasksHasNextPage || tasksFetchingNextPage) return;
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      if (distanceFromBottom < 200) tasksQuery.fetchNextPage();
    },
    [tab, tasksHasNextPage, tasksFetchingNextPage, tasksQuery],
  );

  const heroFaculty = params.faculty ?? overview?.faculty_details?.faculty_name ?? '';
  const [deck, setDeck] = useState<DeckOpen | null>(null);
  const [material, setMaterial] = useState<CoMaterial | null>(null);
  // A shared PPT deck (file_url null) opens the slide viewer, never the file viewer.
  const [deckMaterial, setDeckMaterial] = useState<CoMaterial | null>(null);
  const [simulation, setSimulation] = useState<CoSimulation | null>(null);
  const openMaterial = useCallback(
    (m: CoMaterial) => (isDeck(m) ? setDeckMaterial(m) : setMaterial(m)),
    [],
  );
  const [lbOpen, setLbOpen] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [practiceRun, setPracticeRun] = useState<{
    topics: AdaptiveTopic[];
    title: string;
    /** Set → continue this exact in-progress test instead of starting a new one. */
    resumeId?: number;
  } | null>(null);
  // Study selection is the unit_id ('materials' / 'simulations' for those panels). null
  // until data arrives → resolved to the where-you-left unit, else the first unit.
  const [studySel, setStudySel] = useState<StudySel | null>(null);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const scrollRef = useRef<ScrollView>(null);
  // Set when navigating INTO an activity — on refocus the tasks silently refresh.
  const openedActivityRef = useRef(false);
  // SC-04: set when opening the catch-up runner — on refocus the overview silently
  // refetches so "Where you're slipping" flips "Start a catch-up" → "Resume Track"
  // immediately (the resume state lives in getCourseOverview's action.mode).
  const openedCatchupRef = useRef(false);

  // The whole Analytics tab in one payload; also feeds the Practice tab's leaderboard
  // card, the Overview Next-class attendance gate, and the syllabus/overview "NOW"
  // unit (SGC-32). Fetched eagerly for the whole course page — it's one read and the
  // syllabus drawer (reachable from every tab) needs the `now` flag. Non-blocking.
  const analyticsQuery = useCourseAnalytics(ref, true);
  const analytics = analyticsQuery.data;

  // Syllabus tree for the drawer + overview card. "NOW" tracks where_u_left (the student's
  // own unit) to match the web's study surface; see syllabusUnits (MOB_015/023 — web parity).
  const sylUnits = useMemo(
    () => syllabusUnits(overview, analytics?.unit_analysis?.units),
    [overview, analytics],
  );

  const wl = overview?.where_u_left;
  const resumeUnitId = wl?.unit_id ?? null;
  // The "NOW" unit for EVERY surface (Study, Syllabus, Analytics) = where the student left off
  // (where_u_left). The backend `unit_analysis.now` flag is intentionally NOT used — every
  // surface must agree on the same current unit (MOB_015). Null until the student opens a card.
  const nowUnitId = resumeUnitId;
  // Which section the Study tab opens on, in strict order:
  //   1. the unit the student left off in (where_u_left) — a student mid-course goes back to
  //      their own unit, materials or not; it is already prefetched below, so it opens instantly,
  //   2. Materials, once the course has any — the starting point before any unit is opened,
  //   3. the first unit, when there are no materials either, so the panel is never an empty
  //      state on arrival.
  // The resume unit is only honoured when it exists in this syllabus tree: a unit outside it
  // could not highlight its chip and would load content the panel cannot render. Step 3 waits
  // for the study query to settle, or the default would flip from unit back to Materials as
  // soon as the list streams in.
  const firstUnitId = sylUnits[0]?.unitId ?? null;
  const resumeUnitInSyllabus =
    resumeUnitId != null && sylUnits.some((u) => u.unitId === resumeUnitId) ? resumeUnitId : null;
  const hasMaterials = (study?.materials?.length ?? 0) > 0;
  const studyDefaultSel: StudySel =
    resumeUnitInSyllabus ??
    (hasMaterials || studyLoading ? 'materials' : (firstUnitId ?? 'materials'));
  // A unit also shows once the student taps a unit chip or uses "Continue where you left
  // off"/syllabus jump (which set studySel).
  const selUnitId: StudySel | null = studySel ?? studyDefaultSel;
  // Prefetch the where-you-left unit so "Continue where you left off" opens instantly.
  useUnitStudyContent(ref, resumeUnitId);

  // Deep-link (ImproveLog `dest: 'course_study'`): switch to the target tab IMMEDIATELY on
  // mount — do NOT wait for the overview to load, or the Overview tab flashes its skeleton
  // first before jumping to Study. The Study tab then shows its own loader until ready.
  const deepLinkedTab = useRef(false);
  useEffect(() => {
    if (deepLinkedTab.current) return;
    const { initialTab, focusTopicCode } = params;
    if (!initialTab && !focusTopicCode) return;
    deepLinkedTab.current = true;
    setTab(initialTab ?? 'study');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.initialTab, params.focusTopicCode]);

  // Once the overview (syllabus tree) is in, focus the Study unit that holds the linked topic
  // (mirrors the syllabus drawer's onJump). Runs once; a code that matches no unit just
  // leaves the Study tab on its Materials panel.
  const deepLinkedUnit = useRef(false);
  useEffect(() => {
    if (deepLinkedUnit.current) return;
    const code = params.focusTopicCode;
    if (!code || !overview) return;
    deepLinkedUnit.current = true;
    const unit = (overview.syllabus?.syllabus ?? []).find((u) =>
      u.syllabus_names.some((s) => s.topics.some((t) => t.topic_code === code)),
    );
    if (unit) setStudySel(unit.unit_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.focusTopicCode, overview]);

  useFocusEffect(
    useCallback(() => {
      if (openedActivityRef.current) {
        openedActivityRef.current = false;
        // SGC-20: the tasks query is keyed by the student's real semester, so
        // `tasks(csmId)` (semester 0) never matched and the refetch silently no-op'd —
        // a submitted/graded task stayed stale. The prefix key matches any semester.
        void qc.invalidateQueries({ queryKey: courseKeys.tasksFor(csmId) });
      }
      if (openedCatchupRef.current) {
        openedCatchupRef.current = false;
        // SC-04: after starting/resuming a catch-up, refetch the overview so the
        // slipping CTA reflects the new resume state without leaving the page.
        void qc.invalidateQueries({ queryKey: courseKeys.overview(csmId, params.sectionId) });
      }
    }, [qc, csmId, params.sectionId]),
  );

  const goTab = (k: TabKey): void => {
    // Leaving the Study tab drops the open unit so the next visit lands on the default
    // section (not the last-opened unit) — clearing to null rather than pinning 'materials'
    // keeps the "no materials → open the first unit" rule in effect on the way back.
    // "Continue where you left off" / syllabus jumps set studySel + setTab directly (not
    // goTab), so they still open their unit.
    if (tab === 'study' && k !== 'study') setStudySel(null);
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
  const openTrackRunner = (trackId: number): void => {
    openedCatchupRef.current = true; // SC-04: refetch overview on return (resume state)
    (navigation.getParent() as RootNav)?.navigate('catchup', {
      screen: 'TrackRunner',
      params: { trackId },
    });
  };
  const buildAndStartTrack = (topics: CoTopicRef[]): void => {
    if (!topics.length || !ensureOnline()) return;
    // SGC-30: resume an existing in-progress track over the SAME topics instead of
    // minting a duplicate each time. Check my active tracks first; only build a new
    // one when none matches. (The backend should also make buildTrack idempotent per
    // (csm, topics) — this is the client guard for the reported duplicate catch-ups.)
    const wanted = new Set(topics.map((t) => t.code).filter(Boolean));
    showLoader('Building your track…');
    qc.fetchQuery({ queryKey: catchupKeys.tracks(), queryFn: catchupApi.getTracks })
      .then(async (tracks) => {
        const match = tracks.active.find((t) => {
          const codes = t.topics.map((x) => x.code);
          return codes.length === wanted.size && codes.every((c) => wanted.has(c));
        });
        if (match) {
          showToast('Resuming your catch-up');
          openTrackRunner(match.id);
          return;
        }
        const runner = await catchupApi.buildTrack({ csm: csmId, topics });
        qc.setQueryData(catchupKeys.track(runner.id), runner);
        void qc.invalidateQueries({ queryKey: catchupKeys.tracks() });
        showToast('Catch-up track started');
        openTrackRunner(runner.id);
      })
      .catch((e: unknown) => {
        if (!isOfflineError(e)) showAlert('Could not build the track. Please try again.');
      })
      .finally(hideLoader);
  };

  // Backend resume-awareness (getCourseOverview): an InsightEngine action may carry
  // mode:'resume' + remediation_id when the topic already has an in-progress catch-up
  // track. Then open that track by id (deep-link → getTrack?track_id=… via the runner)
  // instead of building a duplicate; otherwise fall through to the normal build flow.
  // (Supersedes the SGC-30 client guess with the authoritative server signal; the guard
  // inside buildAndStartTrack stays as a fallback.)
  const startTrackFromAction = (
    action: { mode?: string; remediation_id?: number; label?: string } | null | undefined,
    fallbackTopics: CoTopicRef[],
  ): void => {
    if (action?.mode === 'resume' && typeof action.remediation_id === 'number') {
      if (!ensureOnline()) return;
      showToast(action.label ?? 'Resuming your catch-up');
      openTrackRunner(action.remediation_id);
      return;
    }
    buildAndStartTrack(fallbackTopics);
  };

  // SC-06: deep-open the subject's Course-insights tab (getCourseInsights) in the
  // catch-up stack — the mobile equivalent of the web's "Full insights" link.
  const openFullInsights = (): void => {
    (navigation.getParent() as RootNav)?.navigate('catchup', {
      screen: 'CatchupHome',
      params: { insightsCsm: csmId },
    });
  };

  const onSpotlightAction = (s: CoSpotlight): void => {
    const p = s.action?.primary;
    const topics = p?.payload?.topics ?? [];
    // Resume (server-flagged) or a fresh improve → catch-up; startTrackFromAction picks.
    if (p?.mode === 'resume' || (p?.dest === 'improve' && topics.length)) {
      startTrackFromAction(p, topics);
      return;
    }
    if (p?.label) showToast(p.label);
  };

  // Open a task in its own flow — transcribed from the Activity Wall's onAction so
  // both surfaces route identically (origin 'course' returns here after submit).
  const onTaskAction = (a: FacultyItem): void => {
    // Video Assessment (36) — no in-app flow; it's web-only. Any tap shows an OK dialog pointing
    // the student to the web app, matching the Activity Wall + Home behaviour.
    if (a.featureId === 36) {
      showAlert(
        'Video Assessments can only be completed on the web app. Please use the web app to attempt and submit this assessment.',
        undefined,
        'Video Assessment',
      );
      return;
    }
    const isCaseStudyOpen = a.featureId === 34 && a.action === 'Open';
    const chip = taskChip(a);
    // Graded tasks route to their results even when button_phase is absent (SGC-43).
    // A submitted/awaiting-evaluation item has NO valid action (results aren't out), so it
    // must never navigate — even if button_phase is present — otherwise "Awaiting Results"
    // re-opens the (already-ended) exam. Defensive: the button is hidden for these too.
    const actionable =
      (a.buttonPhase != null || isCaseStudyOpen || chip === 'graded') &&
      chip !== 'submitted' &&
      chip !== 'awaiting';
    if (!actionable) {
      showToast(a.phaseLabel || a.action);
      return;
    }
    openedActivityRef.current = true;
    // Route to results when the task is graded — either the backend button_phase says so, or
    // results are released AND the student actually submitted (guards a stale resume
    // button_phase on an already-submitted+graded attempt, matching the "View Results" CTA —
    // see taskChip above for the full reasoning). resultsReleased alone is cohort-level, not
    // proof of this student's own status, so on its own it must never win: it would otherwise
    // route a still-in-progress "Resume" tap, or a genuinely unattempted item, into a results
    // view instead of the real action (and wrongly mark results as seen for either case).
    const viewResults =
      a.statusPill !== 'missed' &&
      (a.buttonPhase === 'view_results' || Boolean(a.resultsReleased && a.submitted));
    const parent = navigation.getParent() as RootNav;
    if (viewResults) void markSeenResults(a.activityId, a.featureId).catch(() => {});
    if (a.featureId === 2 || a.featureId === 10) {
      // Live Interactive Teaching (2 = live lesson/assessment, 10 = live survey). A completed
      // assessment (feature 2) with view_results deep-links straight to the standalone results
      // screen — the session is over, so there's nothing to join. Survey (10) has no results
      // view, so it always falls through to the join flow below (matches WallScreen.tsx).
      if (viewResults && a.featureId === 2) {
        parent?.navigate('live-interactive-teaching', {
          screen: 'LessonResult',
          params: { testId: a.activityId, title: a.title },
        });
        return;
      }
      // The wall payload now carries the session `code`, so we deep-link straight into THAT
      // session (JoinSession auto-joins with it); without a code it falls back to the manual
      // code/QR entry.
      parent?.navigate('live-interactive-teaching', {
        screen: 'JoinSession',
        params: a.code ? { code: a.code } : undefined,
      });
      return;
    }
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
    if (a.featureId === 27) {
      // Projects — the projects detail screen fetches by project_id; the wall's
      // activity_id is the project id for a project activity.
      parent?.navigate('projects', {
        screen: 'ProjectsDetail',
        params: { projectId: String(a.activityId) },
      });
      return;
    }
    if (a.featureId === 44) {
      // Curiosity assessment (MOB_012): the Intro screen reads the assessment id from
      // route params; "View Results" deep-links straight to the (fully built) Results
      // screen. Mirrors the activity-wall routing so both surfaces behave the same.
      parent?.navigate('stu-curiosity-assessment', {
        screen: viewResults ? 'Results' : 'Intro',
        // `attempted` drives Start vs Resume on Intro, same as the Activity Wall passes it.
        params: viewResults
          ? { assessmentId: String(a.activityId) }
          : { assessmentId: String(a.activityId), attempted: a.attempted },
      });
      return;
    }
    if (a.featureId === 32) {
      // Adaptive assessment — mirror the web's /assessment/adaptive/{test_id}. "View Results"
      // opens AdaptiveResults (adaptiveGetTest); "Start/Resume Test" now opens the real runner
      // (AdaptiveExam with a testId → loads adaptiveGetTest + submits per question).
      if (viewResults) {
        parent?.navigate('assessments', {
          screen: 'AdaptiveResults',
          params: { testId: a.activityId, origin: 'course' },
        });
      } else {
        parent?.navigate('assessments', {
          screen: 'AdaptiveExam',
          params: { testId: a.activityId, title: a.title, origin: 'course' },
        });
      }
      return;
    }
    showToast(`${a.type} isn't available in the app yet`);
  };

  // Card telemetry (feeds where_u_left + reading progress). Best-effort, but we keep the
  // LAST card's POST promise so onDeckClose can refetch AFTER it lands, instead of the
  // refetch racing a fire-and-forget POST and missing the just-read card (MOB_014/022/025).
  const lastCardPostRef = useRef<Promise<unknown> | null>(null);
  const onCardSeen = (card: { id: number; deck_id: number }, secs: number): void => {
    lastCardPostRef.current = trackCard
      .mutateAsync({
        college_subject_mapping_id: csmId,
        deck_id: card.deck_id,
        topic_concept_summary_id: card.id,
        // Cap so a backgrounded viewer doesn't report hours on one card.
        time_spent_in_sec: Math.min(Math.max(Math.round(secs), 0), 1800),
      })
      .catch(() => {});
  };

  // Deck closed → reading progress, where-you-left, time-spent & analytics all moved
  // server-side; refresh the unit, the overview (syllabus card / continue card) and
  // analytics (reading %, time-spent card, NOW) so every surface reflects the read.
  const onDeckClose = (): void => {
    const unitId = deck?.unitId;
    setDeck(null);
    const invalidate = (): void => {
      if (unitId != null) void qc.invalidateQueries({ queryKey: courseKeys.unit(csmId, unitId) });
      void qc.invalidateQueries({ queryKey: courseKeys.overview(csmId, params.sectionId) });
      void qc.invalidateQueries({ queryKey: courseKeys.analytics(csmId, params.sectionId) });
    };
    // Refetch only AFTER the last card's progress POST lands, so the just-read card is
    // reflected instead of racing the fire-and-forget POST (MOB_014/022/025).
    const pending = lastCardPostRef.current;
    lastCardPostRef.current = null;
    if (pending) void pending.finally(invalidate);
    else invalidate();
  };

  // Open the adaptive practice player for the given topics (from a recommendation /
  // a completed test's "practice again").
  const startPractice = (topics: AdaptiveTopic[], title: string, resumeId?: number): void => {
    if (!topics.length) {
      showToast('No topics available to practice yet.');
      return;
    }
    if (!ensureOnline()) return;
    setPracticeRun({ topics, title, resumeId });
  };

  // "View results" on a completed practice test — the practice-tests module already has the
  // full results screen (TestRunner boots straight to its 'results' phase for a completed
  // practiceId, backed by getQuizAnalysis), so deep-link there instead of building another one.
  // push (not navigate): every top-level module shares ONE root stack, so if practice-tests is
  // already in history (e.g. the Home "Quizzes" quick action), navigate() would pop back to
  // THAT old entry instead of opening a new one — Back would then skip Course and land on
  // whatever came before it (often Home). push always adds a fresh entry on top of Course.
  const viewPracticeResults = (qz: PracticeVM): void => {
    if (!ensureOnline()) return;
    const parent = navigation.getParent() as RootNav;
    parent?.push('practice-tests', {
      screen: 'TestRunner',
      params: {
        practiceId: Number(qz.id),
        csm: csmId,
        subjectName: params.name,
        scopeLabel: qz.scope,
        topics: qz.topics,
        totalQuestions: qz.total,
      },
    });
  };

  // Tasks badge = the backend's per-subject activity count (matches web). getActivityWall
  // returns `counts.subjects: [{ id: college_subject_mapping_id, count }]`; pick this course's
  // csmId. (The page is scoped to one subject, so only that row's count is shown.)
  const taskCount = tasksQuery.tasks?.counts.subjects.find((s) => s.id === csmId)?.count ?? 0;
  const TABS: { k: TabKey; label: string; icon: ComponentType<IconProps>; badge?: number }[] = [
    { k: 'overview', label: 'Overview', icon: Icon.home },
    { k: 'study', label: 'Study', icon: Icon.book },
    { k: 'tasks', label: 'Tasks', icon: Icon.docs, badge: taskCount },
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
          {/* SGC-24: completion % ring removed from the header (confirmed by Prahalya). */}
          <Touchable
            accessibilityLabel="Syllabus"
            onPress={() => setSyllabusOpen(true)}
            style={styles.heroBtn}
          >
            <Icon.book size={16} color="#fff" />
          </Touchable>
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

      {/* Tasks search — pinned below the tab bar (outside the scrolling content) so it
          stays visible while the list scrolls, instead of scrolling away with it. */}
      {tab === 'tasks' ? (
        <View style={styles.taskSearchWrap}>
          <View style={styles.taskSearch}>
            <Icon.search size={15} color={T.mutedSoft} />
            <TextInput
              value={taskSearch}
              onChangeText={setTaskSearch}
              placeholder="Search tasks…"
              placeholderTextColor={T.mutedSoft}
              style={styles.taskSearchInput}
              // QA: the Paste item showed but pasted nothing here — don't offer it (ISS_070).
              contextMenuHidden
              returnKeyType="search"
            />
            {taskSearch ? (
              <Touchable accessibilityLabel="Clear search" onPress={() => setTaskSearch('')}>
                <Icon.x size={15} color={T.mutedSoft} />
              </Touchable>
            ) : null}
          </View>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.flex1}
        // Clear the Android nav bar / gesture area so the last card (e.g. the Practice
        // leaderboard entry) isn't hidden behind it — applies to all five tabs.
        contentContainerStyle={{ paddingBottom: insets.bottom }}
        showsVerticalScrollIndicator={false}
        onScroll={onTabScroll}
        scrollEventThrottle={100}
      >
        {tab === 'overview' ? (
          <OverviewTab
            tone={tone}
            overview={overview}
            ovLoading={ovLoading}
            sylUnits={sylUnits}
            attendance={analytics?.kpi?.attendance ?? null}
            goTab={goTab}
            openResume={openResume}
            openSyllabus={() => setSyllabusOpen(true)}
            onStartCatchup={startTrackFromAction}
            onSpotlightAction={onSpotlightAction}
            onFullInsights={openFullInsights}
            selfLearn={slSummary}
            onOpenSelfLearn={openSelfLearn}
          />
        ) : null}
        {tab === 'study' ? (
          <StudyTab
            tone={tone}
            subjectRef={ref}
            study={study}
            studyLoading={studyLoading}
            sylUnits={sylUnits}
            nowUnitId={nowUnitId}
            selUnitId={selUnitId}
            setStudySel={setStudySel}
            setMaterial={openMaterial}
            openSimulation={setSimulation}
            openDeck={setDeck}
            selfLearn={slSummary}
            onOpenSelfLearn={openSelfLearn}
          />
        ) : null}
        {tab === 'tasks' ? (
          <TasksTab
            tone={tone}
            status={status}
            tasks={tasksQuery.tasks}
            tasksLoading={tasksQuery.isPending}
            hasMoreTasks={tasksQuery.hasNextPage}
            loadingMoreTasks={tasksQuery.isFetchingNextPage}
            search={taskSearch}
            onAction={onTaskAction}
          />
        ) : null}
        {tab === 'practice' ? (
          <PracticeTab
            tone={tone}
            practice={practice}
            overview={overview}
            subjectName={params.name}
            loading={practiceLoading}
            rank={analytics?.leaderboard?.you_rank ?? 0}
            onStartPractice={startPractice}
            onViewResults={viewPracticeResults}
            openLb={() => setLbOpen(true)}
          />
        ) : null}
        {tab === 'grades' ? (
          <AnalyticsTab
            tone={tone}
            analytics={analytics}
            analyticsLoading={analyticsQuery.isPending}
            courseOutcomes={overview?.course_outcomes ?? []}
            nowUnitId={nowUnitId}
            goTab={goTab}
            openLb={() => setLbOpen(true)}
            subjectName={params.name}
            insets={insets}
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
      {deckMaterial ? (
        <PPTDeckViewer
          material={deckMaterial}
          sectionId={ref.sectionId}
          tone={tone}
          insets={insets}
          onClose={() => setDeckMaterial(null)}
        />
      ) : null}
      {simulation ? (
        <SimulationViewer
          simulation={simulation}
          tone={tone}
          insets={insets}
          onClose={() => setSimulation(null)}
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
      {practiceRun ? (
        <PracticePlayer
          csmId={csmId}
          topics={practiceRun.topics}
          title={practiceRun.title}
          resumeId={practiceRun.resumeId}
          tone={tone}
          insets={insets}
          onClose={(completed) => {
            setPracticeRun(null);
            // A test was run → practice list, analytics trend AND the Overview
            // mastery/readiness change; invalidate overview too so it doesn't stay
            // stale after completion (MOB_017).
            if (completed) {
              void qc.invalidateQueries({ queryKey: courseKeys.practice(csmId) });
              void qc.invalidateQueries({
                queryKey: courseKeys.analytics(csmId, params.sectionId),
              });
              void qc.invalidateQueries({
                queryKey: courseKeys.overview(csmId, params.sectionId),
              });
            }
          }}
        />
      ) : null}
      {lbOpen ? (
        <LeaderboardSheet
          name={params.name}
          leaderboard={analytics?.leaderboard}
          tone={tone}
          insets={insets}
          onClose={() => setLbOpen(false)}
        />
      ) : null}
      {syllabusOpen ? (
        <SyllabusDrawer
          units={sylUnits}
          subjectRef={ref}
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

// ─────────────────────────────────── OVERVIEW ───────────────────────────────
const OverviewTab = ({
  tone,
  overview,
  ovLoading,
  sylUnits,
  attendance,
  goTab,
  openResume,
  openSyllabus,
  onStartCatchup,
  onSpotlightAction,
  onFullInsights,
  selfLearn,
  onOpenSelfLearn,
}: {
  tone: Tone;
  overview?: CourseOverview;
  ovLoading?: boolean;
  sylUnits: SylUnitVM[];
  /** Real course attendance % (getCourseAnalytics) — gates the Next class card. */
  attendance: number | null;
  goTab: (k: TabKey) => void;
  openResume: () => void;
  openSyllabus: () => void;
  onStartCatchup: (
    action: { mode?: string; remediation_id?: number; label?: string } | null | undefined,
    topics: CoTopicRef[],
  ) => void;
  onSpotlightAction: (s: CoSpotlight) => void;
  onFullInsights: () => void;
  /** Self-learning summary for the entry card — undefined until the path is computed. */
  selfLearn?: SLSummary;
  onOpenSelfLearn: () => void;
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
  // If any slipping topic already has an in-progress track, the backend flips its action
  // to mode:'resume' with the existing track id — drives the CTA label + resume-vs-build.
  const slipResume = useMemo(
    () =>
      slipping.find((s) => s.action?.mode === 'resume' && s.action?.remediation_id != null)?.action,
    [slipping],
  );

  // SGC-28: a "strongest" topic at 0% mastery is never valid (untested topics leak
  // into the backend's strongest list on low-activity accounts) — drop them. 0% is
  // legitimate on the "needs work" side, so weak is left unfiltered.
  // Show up to 3 topics in Strongest/Needs-work.
  // Align the cap so the counts match across platforms for the same course/account.
  const strong = (overview?.strongest_topics ?? []).filter((t) => (t.mastery ?? 0) > 0).slice(0, 3);
  const weak = (overview?.weakest_topics ?? []).slice(0, 3);
  const spotlight = overview?.spotlight ?? [];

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

  // "Continue where you left off" — only when the student HAS opened a card AND that
  // deck still has cards left. SGC-31: the pointer stays set after finishing a deck,
  // so without the "not at/after the last card" guard it kept nagging "continue" even
  // after every card was read.
  const wl = overview?.where_u_left;
  const deckFullyRead =
    wl != null &&
    wl.total_cards != null &&
    wl.total_cards > 0 &&
    (wl.card_number ?? 0) >= wl.total_cards;
  const resume =
    wl && wl.deck_id != null && !deckFullyRead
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
      {selfLearn ? <SLOverviewCard sl={selfLearn} tone={tone} onPress={onOpenSelfLearn} /> : null}
      {/* Announcement — ⚠️ MOCK copy (no API), approved */}
      <View style={[styles.announce, { borderColor: `${ORANGE.solid}33` }]}>
        <View style={styles.announceIcon}>
          <Icon.bell size={14} color={ORANGE.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.announceTitle}>{MOCK_ANNOUNCEMENT.title}</Text>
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

      {/* Next class — shown only when the student has real attendance for this course. */}
      {attendance != null && attendance > 0 ? (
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
      ) : null}

      {/* SC-11: "Due soon" removed — the web course Overview has no such section (deadlines
          live in the Tasks tab). Keeping it made the two platforms inconsistent. */}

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
            {/* SC-06: web parity — "Full insights" opens the subject's Course-insights
                tab (getCourseInsights) in the catch-up stack. */}
            <Touchable
              accessibilityLabel="Full insights"
              onPress={onFullInsights}
              style={{ marginLeft: 'auto' }}
            >
              <Text style={[styles.link, { color: tone.ink }]}>Full insights →</Text>
            </Touchable>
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
            label={slipResume?.label ?? 'Start a catch-up'}
            tone={tone.solid}
            leadingIcon={Icon.zap}
            onPress={() => onStartCatchup(slipResume, slipTopics)}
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
              // SC-13: only show the "→" CTA when the action actually navigates
              // (same test onSpotlightAction uses). Otherwise the arrow implied a
              // destination that didn't exist — it just flashed a toast of the label.
              const sp = s.action?.primary;
              const navigable =
                sp?.mode === 'resume' ||
                (sp?.dest === 'improve' && (sp?.payload?.topics?.length ?? 0) > 0);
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
                  {navigable && sp?.label ? (
                    <Text style={[styles.spotCta, { color: tone.ink }]}>{sp.label} →</Text>
                  ) : null}
                </Touchable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Instructor */}
      <View style={styles.card}>
        <SubHead icon={Icon.user} label="Instructor" color={tone.solid} />
        <View style={styles.row}>
          <Avatar initials={initialsOf(instructorName, 'Dr. ')} size={40} />
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.instrName}>{instructorName}</Text>
            <Text style={styles.smallMuted}>{instructorRole || 'Faculty'}</Text>
          </View>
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
  nowUnitId,
  selUnitId,
  setStudySel,
  setMaterial,
  openSimulation,
  openDeck,
  selfLearn,
  onOpenSelfLearn,
}: {
  tone: Tone;
  subjectRef: SubjectRef;
  study?: { materials: CoMaterial[]; simulations?: CoSimulation[] };
  studyLoading?: boolean;
  sylUnits: SylUnitVM[];
  /** The current unit = where the student left off (where_u_left) — highlights the "current"
   *  chip/pill consistently with the Syllabus, Overview & Analytics (MOB_015/023). */
  nowUnitId: number | null;
  selUnitId: StudySel | null;
  setStudySel: (s: StudySel) => void;
  setMaterial: (m: CoMaterial) => void;
  openSimulation: (s: CoSimulation) => void;
  openDeck: (d: DeckOpen) => void;
  /** Self-learning summary for the banner — undefined until the path is computed. */
  selfLearn?: SLSummary;
  onOpenSelfLearn: () => void;
}): JSX.Element => {
  const isMat = selUnitId === 'materials';
  const isSim = selUnitId === 'simulations';
  const unitId = typeof selUnitId === 'number' ? selUnitId : null;
  // Unit list = the overview's syllabus tree (sylUnits) — NOT getStudyContent's own `units`.
  // getStudyContent 400s without a college_account_id, so a course with no faculty account
  // (getCourseOverview's faculty_details: {}) never gets a units list from it, leaving the
  // selector empty even though the overview (already fetched, no account_id needed) already
  // has the full unit list and web shows units straight from that same tree.
  const units = useMemo(
    () => sylUnits.map((u) => ({ unit_id: u.unitId, unit_name: u.name })),
    [sylUnits],
  );
  // Dedupe by id: the backend can return the same material once per unit it's tagged to,
  // so the count badge (array length) showed 6 while React collapsed the duplicate-key
  // rows to 5 — "5 displayed vs 6 total" (MOB_013). Distinct materials keep badge == rows.
  const materials = useMemo(() => {
    const seen = new Set<number>();
    return (study?.materials ?? []).filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [study]);
  // Course-level simulations, already ordered by unit then `order` server-side.
  // `active_status` is not filtered by the API — hide inactive ones here. Production sends
  // it as the number 1 / 0 (the handoff doc shows the string "active").
  const simulations = useMemo(
    () => (study?.simulations ?? []).filter((sm) => isActiveSimulation(sm.active_status)),
    [study],
  );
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
  // SC-049: the unit header bar shows the unit's ACTUAL progress from the loaded unit
  // content (`unit_progress.progress_percentage`) — the overview `course_completion`
  // number stays 0 for a read unit (backend gap, see below), which rendered an empty bar.
  // Fall back to the overview number only until the per-unit content has streamed in.
  const unitContentPct = content?.unit_progress?.progress_percentage;
  const unitPct =
    unitContentPct != null
      ? Math.round(unitContentPct)
      : unitId != null
        ? (unitPctById[unitId] ?? 0)
        : 0;
  const lastDeckId = content?.unit_progress?.last_opened_deck_id ?? null;

  const unitMats = useMemo(
    () => materials.filter((m) => m.type === 'unit_level' && m.unit_id === unitId),
    [materials, unitId],
  );

  const unitNameById = useMemo(
    () => Object.fromEntries(units.map((u) => [u.unit_id, u.unit_name])),
    [units],
  );

  // `showUnit` renders the tagged-unit chip in the bottom-right (only in the all-materials
  // list; on a unit page every material is already that unit, so it's redundant there).
  const materialRow = (m: CoMaterial, compact = false, showUnit = false): JSX.Element => {
    const MIc = materialIcon(m);
    const unitLabel = m.unit_id != null ? unitNameById[m.unit_id] : undefined;
    // SC-21: reflect the "Mark done" state (persisted locally by MaterialViewer under
    // `course.matDone.<id>`) in the list, so a completed material shows a Done badge —
    // parity with the web's "Done" tag. Read on render; the list re-renders when the
    // viewer closes. (Cross-device/web parity needs a backend completion flag — see
    // API dependency.)
    const matDone = storage.getBoolean(`course.matDone.${m.id}`) ?? false;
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
          <Text style={styles.matTitle} numberOfLines={1}>
            {m.name}
          </Text>
          <View style={styles.matMetaRow}>
            <Text style={styles.smallMonoSoft}>{materialMeta(m)}</Text>
            {showUnit && unitLabel ? (
              <View style={[styles.matUnitChip, { backgroundColor: tone.soft }]}>
                <Text style={[styles.matUnitChipText, { color: tone.ink }]} numberOfLines={1}>
                  {unitLabel}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        {matDone ? (
          <Text style={[styles.deckTag, { color: ST.success, backgroundColor: ST.successSoft }]}>
            DONE
          </Text>
        ) : null}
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
          {/* Materials first, then the units. */}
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
          <Touchable
            accessibilityLabel="Simulations"
            onPress={() => setStudySel('simulations')}
            style={[
              styles.unitChip,
              isSim ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
            ]}
          >
            <Icon.playSquare size={13} color={isSim ? '#fff' : T.mutedSoft} />
            <Text style={[styles.unitChipText, { color: isSim ? inkOn(tone.solid) : T.ink }]}>
              Simulations {simulations.length}
            </Text>
          </Touchable>
          {units.map((un, i) => {
            const on = selUnitId === un.unit_id;
            const done = (unitPctById[un.unit_id] ?? 0) === 100;
            const isCurrent = nowUnitId === un.unit_id;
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
        </ScrollView>
      </View>

      <View style={styles.studyBody}>
        {selfLearn ? <SLStudyBanner sl={selfLearn} tone={tone} onPress={onOpenSelfLearn} /> : null}
        {isMat ? (
          <>
            <Text style={styles.studyH2}>Materials</Text>
            <Text style={[styles.smallMuted, { marginBottom: 14 }]}>
              Slides, readings, videos and links shared for this course.
            </Text>
            {materials.length === 0 ? (
              <EmptyState title="No materials yet" body="Course materials will appear here." />
            ) : (
              <View style={{ gap: 8 }}>{materials.map((m) => materialRow(m, false, true))}</View>
            )}
          </>
        ) : isSim ? (
          <>
            <Text style={styles.studyH2}>Simulations</Text>
            <Text style={[styles.smallMuted, { marginBottom: 14 }]}>
              Interactive visualisations for this course — open one to explore it full screen.
            </Text>
            {simulations.length === 0 ? (
              // Web's empty card: play-square icon + one line, centred in a bordered card.
              <View style={styles.simEmpty}>
                <Icon.playSquare size={22} color={T.muted} />
                <Text style={styles.simEmptyText}>
                  No simulations published for this course yet.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {simulations.map((sm) => (
                  // Web row: play-square icon, name, "SIMULATION · UNIT · TOPIC", then ▷ Open.
                  <Touchable
                    key={sm.id}
                    accessibilityLabel={sm.name}
                    onPress={() => openSimulation(sm)}
                    style={[styles.matRow, { borderColor: T.line }]}
                  >
                    <View
                      style={[
                        styles.matIcon,
                        { backgroundColor: tone.soft, width: 34, height: 34 },
                      ]}
                    >
                      <Icon.playSquare size={16} color={tone.solid} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.matTitle} numberOfLines={2}>
                        {sm.name.trim()}
                      </Text>
                      <Text style={[styles.smallMonoSoft, { marginTop: 3 }]}>
                        {['SIMULATION', sm.unit_name, sm.topic_name]
                          .map((x) => x?.trim())
                          .filter(Boolean)
                          .join(' · ')
                          .toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.simOpen}>
                      <Icon.play size={12} color={tone.ink} />
                      <Text style={[styles.simOpenText, { color: tone.ink }]}>Open</Text>
                    </View>
                  </Touchable>
                ))}
              </View>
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
              {nowUnitId === unitId ? (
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
                        // Deck key: index, not t.topic_id — a syllabus with no sub-topics (no
                        // `first`) falls back to topic_id 0 in unitTopics() below, and a unit
                        // with more than one such empty syllabus produced duplicate `0` keys.
                        // ti is always unique since each deck is one array slot.
                        key={ti}
                        accessibilityLabel={t.syllabusName}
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
                          <Text style={styles.deckName}>{t.syllabusName}</Text>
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
  // student_status_pill is the backend's own authoritative status (see FacultyItem.statusPill) —
  // student_phase/button_phase can leak 'view_results'/'view_test_disabled' for an item the
  // student genuinely never attempted (e.g. a Case Study they never selected), so trust the pill
  // over those before anything else below.
  if (a.statusPill === 'missed') return 'missed';
  // the web app shows "Not Attempted" (red, no result to view) EXACTLY when the
  // backend's student_phase is 'not_attempted' — verified against the getActivityWall payload.
  // Key off that, NOT `!attempted`: a released-but-unattempted test whose student_phase is
  // 'view_results' still legitimately shows "View Results" (score 0%) on web, so it must stay
  // 'graded'. Guarded on a closed window (completed/awaiting_results) so an actionable
  // pending/ongoing item that hasn't been attempted yet keeps its Start/Resume CTA.
  // This must win over resultsReleased below (otherwise it would fall to 'graded').
  if (
    a.studentPhase === 'not_attempted' &&
    (a.status === 'completed' || a.status === 'awaiting_results')
  ) {
    return 'missed';
  }
  // Results are out → GRADED + View Results (the student has a result to view; matches web).
  // resultsReleased alone is a COHORT-level flag (results are out for the class), not proof
  // THIS student is done — trusting it alone wrongly promoted a still-in-progress "Resume"
  // item, or a genuinely unattempted one, to "graded"/View Results. Only let it win when the
  // student actually submitted (the case it exists for: a stale button_phase still saying
  // 'resume_test' on an attempt that's already been submitted and graded).
  if (a.buttonPhase === 'view_results' || (a.resultsReleased && a.submitted)) return 'graded';
  // A submitted (not-yet-graded) attempt shows the "Submitted" chip — even in awaiting_results —
  // matching web, which never shows "Awaiting results" for a student who already submitted.
  if (a.submitted) return 'submitted';
  if (a.status === 'awaiting_results') return a.attempted ? 'awaiting' : 'missed';
  if (a.status === 'completed' && !a.attempted && !a.submitted) return 'missed';
  return 'todo';
};

// Placeholder shape for a task card while `tasksLoading` — keeps the tab's layout stable
// (icon + title/subtitle lines + status pill) instead of swapping to a bare spinner.
const TaskCardSkeleton = (): JSX.Element => (
  <View style={styles.taskCard}>
    <View style={styles.taskTop}>
      <Skeleton width={36} height={36} radius={10} />
      <View style={{ flex: 1, gap: 6 }}>
        <Skeleton width="70%" height={13} radius={4} />
        <Skeleton width="45%" height={10} radius={4} />
      </View>
      <Skeleton width={48} height={16} radius={5} />
    </View>
  </View>
);

const TasksSkeleton = (): JSX.Element => (
  <View style={{ gap: 9 }}>
    {[0, 1, 2, 3].map((i) => (
      <TaskCardSkeleton key={i} />
    ))}
  </View>
);

const TasksTab = ({
  tone,
  status,
  tasks,
  tasksLoading,
  hasMoreTasks,
  loadingMoreTasks,
  search,
  onAction,
}: {
  tone: Tone;
  status: ReturnType<typeof TASK_STATUS>;
  tasks?: CourseTasksPage;
  tasksLoading?: boolean;
  /** More pages exist on the server (the wall's own total > what's loaded so far). Paging is
   * triggered by scroll proximity in the parent — this tab just shows the spinner. */
  hasMoreTasks?: boolean;
  loadingMoreTasks?: boolean;
  /** Search value — the box itself is rendered by the parent (pinned below the tab bar); this
   * tab only uses the value to derive `q` for the empty/group-count logic below. */
  search: string;
  onAction: (a: FacultyItem) => void;
}): JSX.Element => {
  // `tasks.items` is already the backend's search-matched set — no local re-filter.
  const allItems = tasks?.items ?? [];
  const items = allItems;
  const q = search.trim().toLowerCase();
  // Pending = the student can still act on it (Start / Resume) and hasn't submitted. A
  // resumable in-progress attempt (button_phase 'resume_test') stays in Pending instead of
  // dropping into Completed just because it's been opened once. Submitted items leave Pending.
  const isPendingItem = (a: FacultyItem): boolean =>
    a.status !== 'upcoming' &&
    !a.submitted &&
    (a.buttonPhase === 'resume_test' ||
      a.buttonPhase === 'start_test' ||
      (a.status === 'ongoing' && !a.attempted));
  const pendingItems = items.filter(isPendingItem);
  const upcomingItems = items.filter((a) => a.status === 'upcoming');
  const completedItems = items.filter((a) => a.status !== 'upcoming' && !isPendingItem(a));
  // counts.phase totals span every page (even ones not fetched yet), so the badge is correct
  // on first load instead of only counting whatever's loaded so far. A search narrows to what's
  // actually loaded/matched though — the backend has no search-aware total, so fall back to the
  // local count then. No backend equivalent exists for "upcoming", so that one stays local.
  const phase = tasks?.counts.phase;
  const groups = [
    {
      key: 'pending' as const,
      label: 'Pending',
      hint: 'open & ticking',
      col: ORANGE,
      items: pendingItems,
      count: !q && phase ? phase.to_do : pendingItems.length,
    },
    {
      key: 'upcoming' as const,
      label: 'Upcoming',
      hint: 'not open yet',
      col: tone,
      items: upcomingItems,
      count: upcomingItems.length,
    },
    {
      key: 'completed' as const,
      label: 'Completed',
      hint: 'submitted or graded',
      col: { ink: ST.success, soft: ST.successSoft },
      items: completedItems,
      count: !q && phase ? phase.graded : completedItems.length,
    },
  ];

  return (
    <View style={[styles.tabPad, { gap: 18 }]}>
      {/* Search box itself is rendered by the parent, pinned below the tab bar (stays visible
          while this tab's content scrolls) — this tab only consumes `search`/`q` for filtering. */}
      {tasksLoading ? (
        <TasksSkeleton />
      ) : !q && allItems.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          body="Everything your faculty assigns for this course shows up here."
        />
      ) : (
        <>
          {items.length === 0 ? (
            <EmptyState title="No matching tasks" body="Try a different search." />
          ) : null}
          {groups.map((g) => {
            if (!g.items.length) return null;
            return (
              <View key={g.key}>
                <View style={[styles.row, { marginBottom: 11 }]}>
                  <Text style={styles.groupLabel}>{g.label}</Text>
                  <Text
                    style={[styles.groupCount, { color: g.col.ink, backgroundColor: g.col.soft }]}
                  >
                    {g.count}
                  </Text>
                  <Text style={[styles.smallMutedSoft, { marginLeft: 'auto' }]}>{g.hint}</Text>
                </View>
                <View style={{ gap: 9 }}>
                  {g.items.map((a) => {
                    const tm = featureMeta(a.featureId);
                    const TI = tm.icon;
                    const chip = taskChip(a);
                    const st = status[chip];
                    const key = a.id;
                    const isPending = g.key === 'pending';
                    const isUpcoming = g.key === 'upcoming';
                    // A graded task is always actionable (view its results) — otherwise a
                    // graded item with no button_phase fell through to the raw `a.action`
                    // text, which could read "Resume" on a graded card (SGC-43).
                    const actionable =
                      (a.buttonPhase != null ||
                        (a.featureId === 34 && a.action === 'Open') ||
                        chip === 'graded') &&
                      // SC-14: a submitted item awaiting evaluation has no action — never
                      // show "Resume"/an action button on an "Awaiting results" card.
                      chip !== 'awaiting' &&
                      // A submitted-but-not-yet-graded attempt has no valid action either: results
                      // aren't out, so the button ("Awaiting Results") must NOT re-open the exam
                      // flow. Show the "Awaiting grading" note instead (see the chip branch below).
                      chip !== 'submitted' &&
                      // SC-051: a not-attempted item has no result to view — no button (matches web).
                      chip !== 'missed';
                    // SC-01: match the web exactly. The web renders a graded task as the
                    // PERCENTAGE ("scored N%"), never a score/marks fraction — because the
                    // activity-wall `marks` total is often 0 (which is what produced "5/0").
                    // Mirror the web: show `score_percentage` rounded to an integer (falling
                    // back to score/marks only when the API omits the percentage but has a
                    // real total). Full "5/100" would still need the backend to send the
                    // correct `marks` — see API dependency.
                    const scorePct =
                      a.scorePercentage != null
                        ? a.scorePercentage
                        : a.marks != null && a.marks > 0 && a.score != null
                          ? (a.score / a.marks) * 100
                          : null;
                    // SC-051: never show a score for a not-attempted item (matches web — it shows
                    // "Not Attempted", not "0%"), even if results were released for the cohort.
                    const showScore = a.resultsReleased && scorePct != null && chip !== 'missed';
                    const scoreText = showScore ? `${Math.round(scorePct)}%` : '';
                    // Announcements render like web: title + "Published <when>" + a Read button
                    // (opens the body popup and marks it seen) — no status chip / plan / score.
                    if (a.featureId === 26) {
                      return (
                        <View key={key} style={[styles.taskCard, { borderColor: T.line }]}>
                          <View style={styles.taskTop}>
                            <View style={[styles.taskIcon, { backgroundColor: tm.tone.soft }]}>
                              <TI size={16} color={tm.tone.solid} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.taskTitle}>{a.title}</Text>
                              <View style={[styles.rowWrap, { marginTop: 7 }]}>
                                <Text style={styles.smallMonoSoft}>{a.type}</Text>
                                {a.start ? (
                                  <View style={styles.row}>
                                    <Icon.clock size={11} color={T.mutedSoft} />
                                    <Text style={styles.smallMonoSoft}>
                                      Published {fmtWhen(a.start)}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            </View>
                            <Touchable
                              accessibilityLabel="Read"
                              onPress={() => {
                                showAlert(
                                  a.description.trim() ||
                                    'No additional details for this notification.',
                                  undefined,
                                  a.title,
                                );
                                void markSeenResults(a.activityId, a.featureId).catch(() => {});
                              }}
                              style={[styles.planBtn, { alignSelf: 'center' }]}
                            >
                              <Icon.book size={13} color={tone.solid} />
                              <Text style={[styles.planBtnText, { color: tone.ink }]}>Read</Text>
                            </Touchable>
                          </View>
                        </View>
                      );
                    }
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
                                style={[
                                  styles.taskStatus,
                                  { color: st.fg, backgroundColor: st.bg },
                                ]}
                              >
                                {/* A missed card's red tag = the backend's own status_pill_display
                                  ("Missed") — matching web exactly; phaseLabel/st.label are only a
                                  fallback for the rare item where the backend omits it. */}
                                {chip === 'missed'
                                  ? a.statusPillDisplay || a.phaseLabel || st.label
                                  : st.label}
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
                                  <Icon.clock
                                    size={11}
                                    color={isPending ? ST.danger : ORANGE.solid}
                                  />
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
                                  {showScore ? ` · ${scoreText}` : ''}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          {g.key === 'completed' && showScore ? (
                            <Text style={styles.gradedScore}>{scoreText}</Text>
                          ) : null}
                        </View>
                        <View style={[styles.row, { marginTop: 11 }]}>
                          {actionable ? (
                            <View style={{ marginLeft: 'auto' }}>
                              <SolidButton
                                // SGC-43: a graded task must never show "Resume" — the CTA
                                // reads "View Results" once results are out, even if the
                                // stale button_phase still said resume_test.
                                label={chip === 'graded' ? 'View Results' : a.action}
                                tone={tone.solid}
                                height={34}
                                onPress={() => onAction(a)}
                              />
                            </View>
                          ) : chip === 'submitted' ? (
                            // Submitted but not yet graded → "Awaiting grading" (matches web).
                            <Text style={[styles.smallMonoSoft, { marginLeft: 'auto' }]}>
                              Awaiting grading
                            </Text>
                          ) : chip === 'awaiting' ? (
                            // SC-14: awaiting evaluation — the status chip already says so;
                            // show a neutral note, not "Resume".
                            <Text style={[styles.smallMonoSoft, { marginLeft: 'auto' }]}>
                              Awaiting evaluation
                            </Text>
                          ) : (
                            <Text
                              style={[
                                styles.smallMonoSoft,
                                { marginLeft: 'auto' },
                                // "Not Attempted" (missed) shows red to match web; other statuses stay grey.
                                chip === 'missed' ? { color: ST.danger } : null,
                              ]}
                            >
                              {/* A missed item shows the backend's own status_pill_display ("Missed")
                                in red — NOT `a.action` or `a.studentPhaseLabel`, which can both leak
                                a stale "View Results" for an item the student never attempted (same
                                leak as student_phase/button_phase — see taskChip above). */}
                              {isUpcoming
                                ? 'Not open yet'
                                : chip === 'missed'
                                  ? a.statusPillDisplay || a.studentPhaseLabel || 'Not Attempted'
                                  : a.action}
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })}
          {/* Next page loads automatically as the shared tab ScrollView nears the bottom
            (parent's onTabScroll) — no "Load more" button, matching web's infinite scroll. */}
          {hasMoreTasks && loadingMoreTasks ? (
            <View style={styles.tabLoadingMore}>
              <Loader label="Loading more…" color={tone.solid} />
            </View>
          ) : null}
        </>
      )}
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
  wrong?: number;
  skipped?: number;
  total?: number;
  when: string;
  /** Topic names for the chip row (matches web's topic chips). */
  topicNames: string[];
  /** Topics to re-run this test ("Practice again"). */
  topics: AdaptiveTopic[];
}
// topic_id → full topic identity (INCLUDING topic_type) from the overview syllabus tree.
// /adaptive/startTest needs topic_type to resolve questions (without it the backend
// allocates 0 questions); the recommendation / practice-test payloads don't carry it,
// so every topic is resolved against the syllabus by id before it's sent.
const buildTopicMeta = (overview: CourseOverview | undefined): Map<number, AdaptiveTopic> => {
  const m = new Map<number, AdaptiveTopic>();
  for (const u of overview?.syllabus?.syllabus ?? [])
    for (const sn of u.syllabus_names ?? [])
      for (const t of sn.topics ?? [])
        if (t.topic_id != null && t.topic_code && t.topic_name && t.topic_type)
          m.set(t.topic_id, {
            topic_id: t.topic_id,
            topic_code: t.topic_code,
            topic_name: t.topic_name,
            topic_type: t.topic_type,
          });
  return m;
};
const toAdaptiveTopics = (
  topics:
    | { topic_id?: number; topic_code?: string; topic_name?: string; topic_type?: string }[]
    | undefined,
  meta?: Map<number, AdaptiveTopic>,
): AdaptiveTopic[] =>
  (topics ?? [])
    .map((t): AdaptiveTopic | null => {
      const full = t.topic_id != null ? meta?.get(t.topic_id) : undefined;
      if (full) return full;
      // No syllabus match — keep only if the raw topic already carries every field.
      if (t.topic_id != null && t.topic_code && t.topic_name && t.topic_type)
        return {
          topic_id: t.topic_id,
          topic_code: t.topic_code,
          topic_name: t.topic_name,
          topic_type: t.topic_type,
        };
      return null;
    })
    .filter((t): t is AdaptiveTopic => t != null);
const practiceVMs = (
  info: PracticeTestsInfo | undefined,
  overview: CourseOverview | undefined,
): PracticeVM[] => {
  if (!info) return [];
  const topicMeta = buildTopicMeta(overview);
  const unitByTopic: Record<string, string> = {};
  // Units in syllabus order → the title lists them in order ("Unit I, Unit II, …"), web-style.
  const orderedUnits: string[] = [];
  // Every topic_id per unit → used to tell "Whole unit" (test covers ALL of the unit's topics)
  // from a partial "N topics" test, matching web.
  const unitTopicIds: Record<string, Set<number>> = {};
  for (const u of overview?.syllabus?.syllabus ?? []) {
    if (u.unit_name && !orderedUnits.includes(u.unit_name)) orderedUnits.push(u.unit_name);
    for (const sn of u.syllabus_names ?? []) {
      for (const t of sn.topics ?? []) {
        if (t.topic_code) unitByTopic[t.topic_code] = u.unit_name;
        unitByTopic[String(t.topic_id)] = u.unit_name;
        if (t.topic_id != null) (unitTopicIds[u.unit_name] ??= new Set()).add(t.topic_id);
      }
    }
  }
  const titleFor = (t: CoPracticeTest): { title: string; scope: string } => {
    const topics = t.topics ?? [];
    const present = new Set(
      topics
        .map((tp) => unitByTopic[tp.topic_code ?? ''] ?? unitByTopic[String(tp.topic_id ?? '')])
        .filter(Boolean),
    );
    // Title = the units this test spans, in syllabus order ("Unit I, Unit II, …").
    const units = orderedUnits.filter((u) => present.has(u));
    // Scope = "Whole unit(s)" only when the test includes EVERY topic of every unit it spans;
    // a partial selection shows "{N} topics" (web behaviour).
    const testIds = new Set(
      topics.map((tp) => tp.topic_id).filter((id): id is number => id != null),
    );
    const whole =
      units.length > 0 &&
      units.every((u) => {
        const ids = unitTopicIds[u];
        return !!ids && ids.size > 0 && [...ids].every((id) => testIds.has(id));
      });
    return {
      title: units.length
        ? units.join(', ')
        : topics.length
          ? (topics[0]!.topic_name ?? 'Practice test')
          : 'Practice test',
      scope: whole
        ? units.length > 1
          ? 'Whole units'
          : 'Whole unit'
        : topics.length
          ? `${topics.length} topics`
          : 'Practice',
    };
  };
  const map = (t: CoPracticeTest, completed: boolean): PracticeVM => {
    const { title, scope } = titleFor(t);
    const dateStr = fmtDMY(t.created_at);
    const mins = t.time_spent ? Math.max(1, Math.round(t.time_spent / 60)) : 0;
    return {
      id: String(t.id),
      title,
      scope,
      qCount: t.total_questions ?? 0,
      status: completed ? 'completed' : 'active',
      // Web shows the raw floating-point score (e.g. 73.3%), not a rounded whole number —
      // keep the decimal here; fmtPct formats it for display.
      score: completed && t.performance != null ? t.performance : undefined,
      correct: t.correct_questions ?? undefined,
      wrong: t.wrong_questions ?? undefined,
      skipped: t.unattempted_questions ?? undefined,
      total: t.total_questions ?? undefined,
      // Completed rows show "28 Jul 2026 · N min"; in-progress just the date (web).
      when: completed && mins > 0 ? `${dateStr} · ${mins} min` : dateStr,
      topicNames: (t.topics ?? []).map((tp) => tp.topic_name ?? '').filter(Boolean),
      topics: toAdaptiveTopics(t.topics, topicMeta),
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
  subjectName,
  loading,
  rank,
  onStartPractice,
  onViewResults,
  openLb,
}: {
  tone: Tone;
  practice?: PracticeTestsInfo;
  overview?: CourseOverview;
  subjectName?: string;
  loading?: boolean;
  rank: number;
  /** resumeId set → continue that exact in-progress test instead of starting a new one. */
  onStartPractice: (topics: AdaptiveTopic[], title: string, resumeId?: number) => void;
  onViewResults: (qz: PracticeVM) => void;
  openLb: () => void;
}): JSX.Element => {
  const quizzes = useMemo(() => practiceVMs(practice, overview), [practice, overview]);
  // Split into In progress / Completed sections with their own counts (web-style).
  const inProgress = useMemo(() => quizzes.filter((q) => q.status === 'active'), [quizzes]);
  const completed = useMemo(() => quizzes.filter((q) => q.status === 'completed'), [quizzes]);
  const recs = practice?.recommendations ?? [];
  // topic_id → full topic (incl. topic_type) from the syllabus — startTest needs it.
  const topicMeta = useMemo(() => buildTopicMeta(overview), [overview]);
  // Every topic in the course syllabus — the fallback seed for a "New practice test"
  // on a fresh account that has no weak-topic recommendations yet (otherwise the first
  // test could never start). A general test then identifies the weak topics.
  const sylTopics = useMemo(() => [...topicMeta.values()], [topicMeta]);
  // "New practice test" (no specific pick) → the top recommendation's weak topics, or
  // the whole syllabus when there are no recommendations yet.
  const newTestTopics = recs[0]?.topics ? toAdaptiveTopics(recs[0].topics, topicMeta) : sylTopics;
  const renderQuiz = (qz: PracticeVM): JSX.Element => {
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
            {done ? 'Completed' : 'In Progress'}
          </Text>
        </View>
        <Text style={styles.qzTitle}>{qz.title}</Text>
        {qz.topicNames.length > 0 ? (
          <View style={styles.qzChips}>
            {qz.topicNames.slice(0, 2).map((n, i) => (
              <Text key={i} style={styles.qzChip} numberOfLines={1}>
                {n}
              </Text>
            ))}
            {qz.topicNames.length > 2 ? (
              <Text style={styles.qzChip}>
                +{qz.topicNames.length - 2} topic{qz.topicNames.length - 2 === 1 ? '' : 's'} more
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text style={styles.smallMonoSoft}>{qz.when}</Text>
        {done ? (
          <>
            <View style={[styles.row, { gap: 12 }]}>
              <Ring value={qz.score ?? 0} size={44} stroke={5} color={sc} track={T.surfaceAlt}>
                <Text style={[styles.smallMonoBold, { color: sc }]}>{fmtPct(qz.score ?? 0)}%</Text>
              </Ring>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.qzCorrect}>
                  {qz.correct}/{qz.total} correct
                </Text>
                <Text style={styles.smallMuted}>
                  <Text style={{ color: ST.danger }}>{qz.wrong ?? 0} wrong</Text>
                  {qz.skipped ? `   ${qz.skipped} skipped` : ''}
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
            <View style={[styles.row, { gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <SolidButton
                  label="View results"
                  tone={tone.solid}
                  leadingIcon={Icon.trend}
                  height={36}
                  fontSize={12.5}
                  onPress={() => onViewResults(qz)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <GhostButton
                  label="Practice again"
                  tone={tone}
                  leadingIcon={Icon.refresh}
                  height={36}
                  onPress={() => onStartPractice(qz.topics, qz.title)}
                />
              </View>
            </View>
          </>
        ) : (
          <SolidButton
            label="Resume"
            tone={tone.solid}
            leadingIcon={Icon.play}
            height={36}
            fontSize={12.5}
            onPress={() => onStartPractice(qz.topics, qz.title, Number(qz.id))}
          />
        )}
      </View>
    );
  };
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
        onPress={() => onStartPractice(newTestTopics, 'Practice test')}
      />

      {/* SC-17: surface the Subject leaderboard near the top so it's reachable without
          scrolling past every practice test (it used to sit only at the very bottom). */}
      <LbEntry rank={rank} tone={tone} onPress={openLb} />

      {loading ? (
        <View style={styles.tabLoading}>
          <Loader label="Loading practice tests…" color={tone.solid} />
        </View>
      ) : quizzes.length === 0 ? (
        <View>
          <SubHead icon={Icon.layers} label="Your practice tests" color={tone.solid} />
          <EmptyState
            title="No practice tests yet"
            body="Start one to build readiness on your weaker topics."
          />
        </View>
      ) : (
        <>
          <SubHead
            icon={Icon.layers}
            label="Your practice tests"
            eyebrow={`${quizzes.length} in ${subjectName ?? ''}`}
            color={tone.solid}
          />
          {inProgress.length > 0 ? (
            <View>
              <View style={[styles.row, { marginBottom: 11 }]}>
                <Text style={styles.groupLabel}>In progress</Text>
                <Text style={[styles.groupCount, { color: tone.ink, backgroundColor: tone.soft }]}>
                  {inProgress.length}
                </Text>
              </View>
              <View style={{ gap: 10 }}>{inProgress.map(renderQuiz)}</View>
            </View>
          ) : null}
          {completed.length > 0 ? (
            <View>
              <View style={[styles.row, { marginBottom: 11 }]}>
                <Text style={styles.groupLabel}>Completed</Text>
                <Text
                  style={[
                    styles.groupCount,
                    { color: ST.success, backgroundColor: ST.successSoft },
                  ]}
                >
                  {completed.length}
                </Text>
              </View>
              <View style={{ gap: 10 }}>{completed.map(renderQuiz)}</View>
            </View>
          ) : null}
        </>
      )}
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
// Pure renderer of getCourseAnalytics — every value comes straight from `analytics.*`
// (compute nothing client-side, per STUDENT_ANALYTICS_HANDOFF.md). Course outcomes
// are the one exception: real data from getCourseOverview, kept from the prototype.
const accColor = (a: number): string => (a >= 75 ? ST.success : a >= 50 ? ST.warning : ST.danger);
const topicColor = (state: string, mastery: number): string =>
  state === 'strong'
    ? ST.success
    : state === 'weak'
      ? ST.danger
      : state === 'borderline'
        ? ST.warning
        : state === 'not_started'
          ? T.mutedSoft // untouched topic (full syllabus now includes these)
          : accColor(mastery);
const medal = (r: number): string | null =>
  r === 1 ? '#E0A100' : r === 2 ? '#9AA0A6' : r === 3 ? '#B06A2C' : null;
const lbInitials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase() || '?';
const roundN = (v: number | null | undefined): number => Math.round(v ?? 0);

const SWOC_META = [
  { key: 'strengths', label: 'Strengths', col: ST.success, soft: ST.successSoft, ic: Icon.trophy },
  { key: 'weaknesses', label: 'Weaknesses', col: ST.danger, soft: ST.dangerSoft, ic: Icon.flame },
  {
    key: 'opportunities',
    label: 'Opportunities',
    col: TEAL.solid,
    soft: TEAL.soft,
    ic: Icon.target,
  },
  { key: 'challenges', label: 'Challenges', col: ORANGE.solid, soft: ORANGE.soft, ic: Icon.flag },
] as const;

const AnalyticsTab = ({
  tone,
  analytics,
  analyticsLoading,
  courseOutcomes,
  nowUnitId,
  goTab,
  openLb,
  subjectName,
  insets,
}: {
  tone: Tone;
  analytics?: CourseAnalytics;
  analyticsLoading?: boolean;
  courseOutcomes: CoOutcome[];
  // The "NOW" unit for every surface = where the student left off (MOB_015); the Analytics
  // unit list marks this rather than the backend `unit_analysis.now` flag so all tabs agree.
  nowUnitId: number | null;
  goTab: (k: TabKey) => void;
  openLb: () => void;
  subjectName: string;
  insets: EdgeInsets;
}): JSX.Element => {
  const attendanceOn = useFeature('attendance');
  // Topic analysis card only previews the top 6 (below) — "View all N topics" opens every
  // topic in a sheet, matching web.
  const [topicsOpen, setTopicsOpen] = useState(false);
  // Time-spent chart tooltip — web shows the value on hover; mobile has no hover, so a tap
  // on a segment shows/toggles the same info here instead.
  const [timeTip, setTimeTip] = useState<{ i: number; catKey: string; hrs: number } | null>(null);
  if (analyticsLoading || !analytics) {
    return (
      <View style={styles.tabLoading}>
        <Loader label="Loading analytics…" color={tone.solid} />
      </View>
    );
  }
  const {
    kpi,
    performance,
    attendance,
    topic_analysis,
    unit_analysis,
    practice_trend,
    time_spent,
  } = analytics;
  const lb = analytics.leaderboard;
  const aiRead = analytics.ai_summary?.read ?? '';
  const swoc = analytics.swoc;

  const perfPct = roundN(kpi.performance);
  const attPct = roundN(kpi.attendance);
  // Practice tile shows the SAME figure as the web — the average accuracy across practice
  // attempts (`practice_trend.avg`, which the trend card below also reports). `kpi.practice`
  // is a different readiness score and made mobile read 21% where the web read 9%.
  const pracPct = roundN(practice_trend.avg);
  const cls = kpi.attendance_classes;
  const hasClasses = cls != null && cls.attended != null && cls.total != null;
  // Attendance shown only when the feature is enabled (runtime + brand gate) AND this course
  // actually tracks it (backend attendance.available:false → no tracking, MOB_010). Gates both the
  // KPI tile and the big attendance block below.
  const attAvailable = attendanceOn && attendance.available !== false;
  const reading = kpi.reading;

  const kpis = [
    {
      v: `${perfPct}%`,
      l: 'Performance',
      s: 'running avg',
      col: gradeColor(perfPct),
      ic: Icon.trend,
    },
    // Attendance tile only when the course actually tracks attendance (MOB_010).
    ...(attAvailable
      ? [
          {
            v: `${attPct}%`,
            l: 'Attendance',
            s: hasClasses ? `${cls!.attended}/${cls!.total} classes` : 'this sem',
            col: attPct >= 75 ? ST.success : ST.danger,
            ic: Icon.users,
          },
        ]
      : []),
    {
      v: `${pracPct}%`,
      l: 'Practice',
      s: `${kpi.practice_count ?? 0} tests`,
      col: accColor(pracPct),
      ic: Icon.target,
    },
    {
      v: `${reading?.opened ?? 0}/${reading?.total ?? 0}`,
      l: 'Reading',
      s: `${roundN(reading?.mastery)}% mastery`,
      col: tone.solid,
      ic: Icon.book,
    },
  ];

  // Performance card
  const perfRing = roundN(performance.performance);

  // Attendance card
  const attRing = roundN(attendance.pct);
  const attHasClasses = attendance.attended != null && attendance.total != null;
  const attTrend = attendance.weekly_trend ?? [];

  // Unit analysis colors
  const unitColor = (c: number): string =>
    c >= 100 ? ST.success : c > 0 ? tone.solid : T.mutedSoft;

  // Practice trend
  const trendValues = (practice_trend.tests ?? []).map((t) => t.performance);

  // Time spent (3 categories, stacked columns). SGC-33: the API key is `buckets`
  // (not `weeks`) — reading/practice/assignments per period actually populate here.
  // Granularity is 'daily' for the first 14 days of the semester, then 'weekly';
  // label the x-axis accordingly (D1… vs W1…).
  const weeks = time_spent.buckets ?? [];
  const timeTick = time_spent.granularity === 'daily' ? 'D' : 'W';
  const weekTotal = (wk: { reading: number; practice: number; assignments: number }): number =>
    (wk.reading ?? 0) + (wk.practice ?? 0) + (wk.assignments ?? 0);
  const maxWeek = Math.max(1, ...weeks.map(weekTotal));
  const totalHours = time_spent.total_hours ?? weeks.reduce((a, wk) => a + weekTotal(wk), 0);
  const timeCats = [
    { k: 'reading' as const, l: 'Reading', col: tone.solid },
    { k: 'practice' as const, l: 'Practice', col: TEAL.solid },
    { k: 'assignments' as const, l: 'Assignments', col: ORANGE.solid },
  ];

  // Leaderboard card rows: `top` already includes you when you're near the top;
  // otherwise append the `you` row so the student always sees their standing.
  const lbRows = lb ? (lb.top.some((r) => r.is_you) || !lb.you ? lb.top : [...lb.top, lb.you]) : [];

  const quadrant = (key: (typeof SWOC_META)[number]['key']): AnSwocItem[] =>
    (swoc?.quadrants?.[key] ?? []) as AnSwocItem[];

  return (
    <View style={[styles.tabPad, { gap: 14 }]}>
      {/* AI coach summary */}
      {aiRead ? (
        <View
          style={[styles.aiCard, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
        >
          <View style={[styles.aiIcon, { backgroundColor: T.surface }]}>
            <Icon.sparkles size={15} color={tone.solid} />
          </View>
          <Text style={styles.aiText}>{aiRead}</Text>
        </View>
      ) : null}

      {/* KPIs — 4 tiles */}
      <View style={styles.grid2}>
        {kpis.map((k, i) => {
          const KI = k.ic;
          return (
            <View key={i} style={[styles.card, styles.statCard]}>
              <View style={styles.row}>
                <KI size={14} color={k.col} />
                <Text style={styles.kpiLabel}>{k.l}</Text>
              </View>
              {/* SGC-16: wrap so a wide value (e.g. "336/336") pushes the subtitle
                  ("N% mastery") onto the next line instead of out of the tile. */}
              <View style={[styles.row, { alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }]}>
                <Text style={[styles.kpiValue, { color: k.col }]}>{k.v}</Text>
                <Text style={[styles.smallMutedSoft, { flexShrink: 1 }]}>{k.s}</Text>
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
            value={perfRing}
            size={52}
            stroke={6}
            color={gradeColor(perfRing)}
            track={T.surfaceAlt}
          >
            <Text style={[styles.smallMonoBold, { color: gradeColor(perfRing) }]}>{perfRing}%</Text>
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.instrName}>Running average</Text>
            <Text style={styles.smallMuted}>
              Across {performance.assessment_count ?? 0} graded items
            </Text>
          </View>
        </View>
        {performance.assessments.length === 0 ? (
          <Text style={styles.smallMutedSoft}>No graded assessments yet.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {performance.assessments.map((g, i) => {
              const pct = roundN(g.percentage);
              return (
                <View key={i}>
                  <View style={[styles.row, { marginBottom: 5 }]}>
                    <Text style={[styles.gradeName, { flex: 1 }]} numberOfLines={1}>
                      {g.name}
                    </Text>
                    {g.type ? <Text style={styles.gradeType}>{g.type}</Text> : null}
                    <Text style={[styles.gradeScore, { color: gradeColor(pct) }]}>
                      {g.score}/{g.max}
                    </Text>
                  </View>
                  <Bar value={pct} color={gradeColor(pct)} height={6} track={T.surfaceAlt} />
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Attendance — hidden when the feature is off or the course has no tracking (available:false). */}
      {attAvailable ? (
        <View style={styles.card}>
          <SubHead icon={Icon.users} label="Attendance" eyebrow="presence" color={tone.solid} />
          <View style={[styles.row, { gap: 13, marginBottom: attTrend.length ? 14 : 0 }]}>
            <Ring
              value={attRing}
              size={52}
              stroke={6}
              color={attRing >= 75 ? ST.success : ST.danger}
              track={T.surfaceAlt}
            >
              <Text
                style={[styles.smallMonoBold, { color: attRing >= 75 ? ST.success : ST.danger }]}
              >
                {attRing}%
              </Text>
            </Ring>
            <View style={{ flex: 1, minWidth: 0 }}>
              {attHasClasses ? (
                <Text style={styles.instrName}>
                  {attendance.attended} of {attendance.total} classes
                </Text>
              ) : (
                <Text style={styles.instrName}>{attRing}% this semester</Text>
              )}
              <Text style={[styles.smallMuted, attRing < 75 ? { color: ST.danger } : null]}>
                {attRing >= 75 ? 'Above the 75% line' : 'Below the 75% requirement'}
              </Text>
            </View>
          </View>
          {attTrend.length ? (
            <>
              <Text style={styles.chartLabel}>WEEKLY TREND</Text>
              <View style={styles.chart}>
                {attTrend.map((wk, i) => {
                  const v = roundN(wk.pct ?? wk.percentage ?? 0);
                  return (
                    <View key={i} style={styles.chartCol}>
                      <View
                        style={[
                          styles.chartBar,
                          {
                            height: v * 0.42,
                            backgroundColor: i === attTrend.length - 1 ? tone.solid : tone.soft,
                          },
                        ]}
                      />
                      <Text style={styles.chartTick}>W{i + 1}</Text>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      {/* Topic analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.target}
          label="Topic analysis"
          eyebrow={`${topic_analysis.studied} studied · ${topic_analysis.not_started} not started`}
          color={tone.solid}
        />
        {topic_analysis.topics.length === 0 ? (
          <Text style={styles.smallMutedSoft}>
            No topic mastery yet — open a few decks to begin.
          </Text>
        ) : (
          <View style={{ gap: 10 }}>
            {topic_analysis.topics.slice(0, 6).map((t) => {
              const m = roundN(t.mastery);
              return (
                <View key={t.code}>
                  <View style={[styles.spread, { marginBottom: 4 }]}>
                    <Text
                      style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                      numberOfLines={1}
                    >
                      {t.name}
                    </Text>
                    <Text style={[styles.smallMono, { color: topicColor(t.state, m) }]}>{m}%</Text>
                  </View>
                  <Bar value={m} color={topicColor(t.state, m)} height={6} track={T.surfaceAlt} />
                </View>
              );
            })}
          </View>
        )}
        {topic_analysis.topics.length > 6 ? (
          <View style={{ marginTop: 12 }}>
            <GhostButton
              label={`View all ${topic_analysis.total} topics`}
              tone={tone}
              trailingIcon={Icon.arrowRight}
              onPress={() => setTopicsOpen(true)}
            />
          </View>
        ) : null}
        {topic_analysis.weakest?.line ? (
          <Text style={styles.weakNote}>{topic_analysis.weakest.line}</Text>
        ) : null}
      </View>

      {/* Unit analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.layers}
          label="Unit analysis"
          eyebrow={`${unit_analysis.complete}/${unit_analysis.total} complete`}
          color={tone.solid}
        />
        <View style={{ gap: 11 }}>
          {unit_analysis.units.map((u) => {
            const c = roundN(u.completion);
            const cc = unitColor(c);
            return (
              <View key={u.unit_id}>
                <View style={[styles.spread, { marginBottom: 4 }]}>
                  <Text
                    style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                    numberOfLines={1}
                  >
                    {u.unit_name}
                    {u.unit_id === nowUnitId ? '  •  NOW' : ''}
                  </Text>
                  <Text style={[styles.smallMono, { color: cc }]}>{c}%</Text>
                </View>
                <Bar value={c} color={cc} height={6} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </View>

      {/* Practice — TREND */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.zap}
          label="Practice"
          eyebrow={`${practice_trend.count ?? 0} tests · avg ${roundN(practice_trend.avg)}%`}
          color={tone.solid}
        />
        {trendValues.length === 0 ? (
          <Text style={[styles.smallMuted, { marginBottom: 13 }]}>
            No completed practice tests yet — a few sets will sharpen your weak topics.
          </Text>
        ) : (
          <PracticeTrendChart values={trendValues} tone={tone} />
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

      {/* Time spent — 3 categories, stacked */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.clock}
          label="Time spent"
          eyebrow={`${+totalHours.toFixed(1)} hrs${time_spent.granularity ? ` · ${time_spent.granularity}` : ''}`}
          color={tone.solid}
        />
        {weeks.length === 0 ? (
          <Text style={styles.smallMutedSoft}>No study time logged yet.</Text>
        ) : (
          <>
            <View style={[styles.chart, { height: 58, marginBottom: 13, alignItems: 'flex-end' }]}>
              {weeks.map((wk, i) => {
                // Daily buckets carry an ISO date ("2026-07-16") in `label`. The phone column is
                // too narrow for the full display string, so the tick shows the DAY only ("16"),
                // sliced from the ISO date — every day still gets a label and it fits without
                // truncating. Every other granularity (weekly, …) shows the API's own
                // human-readable `display` string ("13 Jul") instead of the raw period key
                // (`label` alone is an ISO year+week code like "202629" — meaningless to a
                // student; matches the web app's Time Spent chart labels).
                const tickLabel = wk.label && wk.label.length === 10 ? wk.label.slice(8) : null;
                const periodLabel = wk.display ?? wk.label ?? `${timeTick}${i + 1}`;
                return (
                  <View key={i} style={styles.chartCol}>
                    {/* Web shows the value on hover; there's no hover on mobile, so a tap floats
                        it right above that bar instead — same info, no layout shift. */}
                    {timeTip?.i === i ? (
                      <View style={styles.timeTipFloat} pointerEvents="none">
                        <Text
                          style={[
                            styles.timeTipFloatText,
                            { color: tone.ink, backgroundColor: tone.soft },
                          ]}
                        >
                          {timeTip.hrs.toFixed(1)}h
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.stackCol}>
                      {timeCats.map((cat) => {
                        const hrs = (wk[cat.k] ?? 0) as number;
                        const hgt = (hrs / maxWeek) * 46;
                        if (hgt <= 0) return null;
                        const active = timeTip?.i === i && timeTip.catKey === cat.k;
                        return (
                          <Touchable
                            key={cat.k}
                            accessibilityLabel={`${cat.l} ${hrs.toFixed(1)} hours on ${periodLabel}`}
                            onPress={() => setTimeTip(active ? null : { i, catKey: cat.k, hrs })}
                            style={{
                              height: hgt,
                              backgroundColor: cat.col,
                              opacity: active ? 0.7 : 1,
                            }}
                          />
                        );
                      })}
                    </View>
                    <Text style={styles.chartTick} numberOfLines={1}>
                      {tickLabel ?? periodLabel}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.splitLegend}>
              {timeCats.map((cat) => (
                <View key={cat.k} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: cat.col }]} />
                  <Text style={styles.legendText}>{cat.l}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>

      {/* Class leaderboard — hidden for now */}
      {false && (
        <View style={styles.card}>
          <SubHead
            icon={Icon.trophy}
            label="Class leaderboard"
            eyebrow={`you're #${lb?.you_rank ?? 0} of ${lb?.section_size ?? 0}`}
            color={tone.solid}
          />
          {lbRows.length === 0 ? (
            <Text style={styles.smallMutedSoft}>No ranking yet for this section.</Text>
          ) : (
            <View style={{ gap: 6 }}>
              {lbRows.map((r) => {
                const md = medal(r.rank);
                return (
                  <View
                    key={r.student_id}
                    style={[
                      styles.lbRow,
                      {
                        backgroundColor: r.is_you ? tone.soft : T.surfaceAlt,
                        borderColor: r.is_you ? `${tone.solid}55` : 'transparent',
                      },
                    ]}
                  >
                    <Text style={[styles.lbRank, { color: md ?? (r.is_you ? tone.ink : T.muted) }]}>
                      {r.rank}
                    </Text>
                    <Avatar initials={lbInitials(r.name)} uri={r.profile_pic} size={27} />
                    <Text
                      style={[
                        styles.lbName,
                        { fontFamily: r.is_you ? FONTS.sansBold : FONTS.sansMedium },
                      ]}
                      numberOfLines={1}
                    >
                      {r.is_you ? `${r.name} (you)` : r.name}
                    </Text>
                    {md ? <Icon.trophy size={12} color={md} /> : null}
                    <Text style={[styles.lbPts, { color: r.is_you ? tone.ink : T.muted }]}>
                      {r.points} pts
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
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
      )}

      {/* SWOC */}
      <View style={styles.card}>
        <SubHead icon={Icon.layers} label="SWOC analysis" color={tone.solid} />
        <View style={styles.swocGrid}>
          {SWOC_META.map((qd) => {
            const items = quadrant(qd.key);
            const QI = qd.ic;
            return (
              <View key={qd.key} style={styles.swocCell}>
                <View
                  style={[
                    styles.swocHead,
                    { backgroundColor: qd.soft, borderBottomColor: `${qd.col}22` },
                  ]}
                >
                  <View style={styles.swocHeadIcon}>
                    <QI size={12} color={qd.col} />
                  </View>
                  {/* SGC-15: long labels ("Opportunities") shrink/ellipsize instead of
                      spilling out of the quadrant's head box. */}
                  <Text style={styles.swocLabel} numberOfLines={1}>
                    {qd.label}
                  </Text>
                  <Text style={[styles.swocCount, { color: qd.col }]}>{items.length || ''}</Text>
                </View>
                <View style={styles.swocBody}>
                  {items.length ? (
                    items.slice(0, 3).map((it, i) => (
                      <View key={i} style={styles.swocItem}>
                        <View style={[styles.swocDot, { backgroundColor: qd.col }]} />
                        <Text style={styles.swocText}>{it.headline}</Text>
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

      {/* Course outcomes — real COs from getCourseOverview (kept from the prototype) */}
      {courseOutcomes.length > 0 ? (
        <View style={styles.card}>
          <SubHead
            icon={Icon.grad}
            label="Course outcomes"
            eyebrow="what you'll be able to do"
            color={tone.solid}
          />
          <View style={{ gap: 12 }}>
            {courseOutcomes.map((o) => (
              <View key={o.id}>
                {/* Internal CO identifier (e.g. CO258) hidden — show only the outcome text. */}
                <View style={styles.coRow}>
                  <Text style={styles.coText}>{o.title}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {topicsOpen ? (
        <TopicsSheet
          subjectName={subjectName}
          topics={topic_analysis.topics}
          studied={topic_analysis.studied}
          notStarted={topic_analysis.not_started}
          tone={tone}
          insets={insets}
          topicColor={topicColor}
          onClose={() => setTopicsOpen(false)}
        />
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
  tabLoadingMore: { alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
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
  spotCta: { fontSize: 11.5, fontFamily: FONTS.sansBold, marginTop: 2 },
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
  simOpen: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 8 },
  simOpenText: { fontFamily: FONTS.sansSemibold, fontSize: 13 },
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
  simEmpty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 40,
    paddingHorizontal: 16,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
  },
  simEmptyText: { fontSize: 13, color: T.muted, textAlign: 'center' },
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
  matMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  matUnitChip: {
    flexShrink: 0,
    maxWidth: 96,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  matUnitChipText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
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
  taskSearchWrap: {
    backgroundColor: T.bg,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  taskSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  taskSearchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.sans,
    color: T.ink,
    padding: 0,
  },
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
  qzChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  qzChip: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    maxWidth: 150,
    overflow: 'hidden',
  },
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
  gradeType: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    backgroundColor: T.surfaceAlt,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    marginHorizontal: 6,
    overflow: 'hidden',
  },
  gradeScore: { fontSize: 11.5, fontFamily: FONTS.monoBold, minWidth: 48, textAlign: 'right' },
  chartLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: 50 },
  chartCol: { flex: 1, alignItems: 'center', gap: 4, position: 'relative' },
  chartBar: { width: '100%', maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartTick: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  // Floats just above the bar it belongs to — absolutely positioned so it never shifts the
  // chart's own layout (a fixed row above the chart did, which is why this replaced it).
  timeTipFloat: {
    position: 'absolute',
    bottom: 54,
    left: -20,
    right: -20,
    alignItems: 'center',
    zIndex: 5,
  },
  timeTipFloatText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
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
  stackCol: {
    width: '100%',
    maxWidth: 24,
    height: 46,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 10, fontFamily: FONTS.mono, color: T.muted },
  // AI coach summary
  aiCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  aiIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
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
  swocLabel: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, flexShrink: 1 },
  swocCount: { marginLeft: 'auto', fontSize: 9.5, fontFamily: FONTS.monoBold },
  swocBody: { paddingVertical: 9, paddingHorizontal: 11 },
  swocItem: { flexDirection: 'row', gap: 7, marginBottom: 7 },
  swocDot: { width: 5, height: 5, borderRadius: 3, marginTop: 5 },
  swocText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
  coRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  coText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
});
