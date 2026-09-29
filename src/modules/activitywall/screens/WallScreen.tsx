// Activity Wall — "From your faculty". Fully server-driven: All/To-do/Graded tabs map
// to the API `phase`, paging is `useInfiniteQuery` (footer spinner), search/course/
// type go as params. Semester = getProfile.semester_id (dropdown 1…current); course
// chips + counts come from getActivityWall `counts` (unfiltered facets query); Type
// options come from getFeaturesList.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { type RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { ensureOnline, showAlert, showToast, withLoader } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { plannerApi } from '@modules/planner';

import { FacultyActivity, PageHeader, WallDropdown, planDeadline } from '../components';
import { Icon } from '../Icons';
import {
  fetchActivityWall,
  fetchFeatures,
  markNotificationRead,
  markSeenResults,
  type FeatureOpt,
  type SubjectCount,
} from '../services/activityWallApi';
import type { ActivitywallStackParamList, FacultyItem, WallTab } from '../types';
import { FONTS, inkOn, PRIMARY, T } from '../theme';
import { WallSkeleton } from './WallSkeleton';

const PAGE_SIZE = 20;
// Push-notification focus: how many wall pages to load looking for the pushed card before giving
// up and just staying on the wall (the server order isn't meaningful, so it may not be on page 1).
const FOCUS_MAX_PAGES = 5;
// Pause after scrolling to the focused card so the student sees which one opens.
const FOCUS_TAP_DELAY_MS = 450;
const ALL_TYPES = 'All types';

// Parse the wall's "YYYY-MM-DD HH:MM:SS" (local, no timezone) start into epoch ms. Used only to
// know WHEN an upcoming activity is due, so the wall can auto-refresh at that boundary (#4).
const parseMs = (s: string | null): number | null => {
  if (!s) return null;
  const [datePart, timePart] = s.split(' ');
  const [y, mo, d] = (datePart ?? '').split('-').map(Number);
  const [h, mi, se] = (timePart ?? '0:0:0').split(':').map(Number);
  if (!y || !mo || !d) return null;
  return new Date(y, mo - 1, d, h || 0, mi || 0, se || 0).getTime();
};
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
  // Session-local "just added" set — keyed by activity id, for instant ✓ feedback before the
  // planner refetch lands. Persistent ✓ across refresh comes from `plannedKeys` below.
  const [plan, setPlan] = useState<Set<number>>(new Set());
  // Session-local "just read" set for Announcements — instant "Read ✓" on tap, before markRead's
  // on-success cache patch lands. Durable read status comes from the wall's `seen_results` (→ isRead).
  const [read, setRead] = useState<Set<number>>(new Set());
  const qc = useQueryClient();
  // Set when we navigate INTO an activity (Start/Resume/View Results). On returning to the wall we
  // silently refetch so a just-started/submitted activity shows its fresh status/button.
  const openedActivityRef = useRef(false);
  // Skip the refetch on the very first focus (the initial mount already fetches).
  const firstFocus = useRef(true);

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
    // Always treat wall data as stale so switching filter/tab (a new queryKey) refetches the
    // latest from the server instead of showing a cached page (faculty edits show without a
    // manual refresh).
    staleTime: 0,
  });

  // Ordering. getActivityWall returns no meaningful order (it sent an activity that ended 4 days
  // ago above one that ended today) and the request carries no sort param, so the wall orders
  // what it has — by what the student can DO with it, then by date within each group:
  //   0. live now and NOT yet submitted — Start / Resume / Join. Most recently STARTED first.
  //   1. upcoming — soonest start first (what's next).
  //   2. results available ("View Results") — most recently ended first.
  //   3. everything else (already submitted, awaiting results, missed, no CTA) — most recently
  //      ended first.
  // Undated activities keep server order at the bottom of their group rather than jumping around.
  //
  // Activity Wall issue #1 (QA 2026-09-03): "the latest activity should be displayed first".
  // Group 0 used to be every upcoming/ongoing activity ordered by SOONEST DEADLINE, and it went by
  // the activity's own status alone — so something the student had ALREADY SUBMITTED still sat in
  // the top group, and because it started earlier its deadline was earlier, so it was listed above
  // an activity that had just started. Now a submitted activity drops to group 3 (nothing left to
  // do), live activities show newest first, and upcoming ones get their own group so a future start
  // can't outrank something live now. Trade-off, accepted: among live activities, one that started
  // earlier and closes soon is no longer pinned to the very top.
  //
  // ⚠️ This can only order the pages ALREADY FETCHED (PAGE_SIZE at a time). If the server's own
  // order is arbitrary, a later page can hold an item that belongs higher up, so the list
  // re-orders as it pages in. The durable fix is an `order_by` on getActivityWall.
  const items = useMemo(() => {
    const all = query.data?.pages.flatMap((p) => p.items) ?? [];
    const rank = (a: FacultyItem): 0 | 1 | 2 | 3 =>
      a.status === 'ongoing' && !a.submitted
        ? 0
        : a.status === 'upcoming'
          ? 1
          : a.buttonPhase === 'view_results'
            ? 2
            : 3;
    // The date each group sorts on, and its direction:
    //   0 → start, newest first · 1 → start, soonest first · 2/3 → end, most recent first.
    const at = (a: FacultyItem, r: number): number | null =>
      r === 0 || r === 1
        ? (parseMs(a.start) ?? parseMs(a.end))
        : (parseMs(a.end) ?? parseMs(a.start));
    return all
      .map((a, i) => ({ a, i })) // index keeps the sort stable for equal/absent dates
      .sort((x, y) => {
        const rx = rank(x.a);
        const ry = rank(y.a);
        if (rx !== ry) return rx - ry;
        const tx = at(x.a, rx);
        const ty = at(y.a, ry);
        if (tx == null || ty == null)
          return tx == null && ty == null ? x.i - y.i : tx == null ? 1 : -1;
        // Upcoming counts UP to its start; every other group lists the most recent first.
        return rx === 1 ? tx - ty : ty - tx;
      })
      .map((e) => e.a);
  }, [query.data]);

  // #4 — auto-refresh when an upcoming activity reaches its start time. The card's status and CTA
  // come straight from the backend `activity_phase`; a student sitting on the wall when a test's
  // start time passes would otherwise keep seeing "Upcoming" until they manually refresh. Schedule
  // one silent refetch just after the soonest upcoming start so the backend's flip surfaces on its
  // own. (If the backend itself is slow to flip the phase, that lag is a backend fix — this only
  // removes the "you must pull-to-refresh" gap.) Capped at 6h so we never hold a giant timer (and
  // dodge setTimeout's ~24-day overflow); a nearer refetch/refocus reschedules it.
  useEffect(() => {
    const now = Date.now();
    const future = items
      .filter((a) => a.status === 'upcoming')
      .map((a) => parseMs(a.start))
      .filter((t): t is number => t != null && t > now);
    if (!future.length) return undefined;
    const delay = Math.min(...future) - now + 2000;
    if (delay > 6 * 3_600_000) return undefined;
    const id = setTimeout(() => void qc.invalidateQueries({ queryKey: ['activitywall'] }), delay);
    return () => clearTimeout(id);
  }, [items, qc]);

  // Subject chips + misc = the student's FULL set of subjects for the semester. Keyed by semId
  // ONLY (no search / course / type), so the chips stay STABLE — they don't vanish while typing
  // in Search or when a filter is picked. (Bug: chips disappeared on search.)
  const facetsQuery = useQuery({
    queryKey: ['activitywall', 'facets', semId],
    queryFn: () => fetchActivityWall({ phase: 'all', page: 1, pageSize: 1, semesterId: semId }),
    enabled: semId != null,
    staleTime: 0,
  });
  const subjects: SubjectCount[] = facetsQuery.data?.counts?.subjects ?? [];
  const miscCount = facetsQuery.data?.counts?.misc?.count ?? 0;

  // Activities already in the planner (created via "Add to Planner"), keyed "<feature>:<activity>".
  // Read from the planner's own tasks so the ✓ survives a refresh and blocks duplicate adds.
  const plannedQuery = useQuery({
    queryKey: ['activitywall', 'plannedKeys'],
    queryFn: plannerApi.getPlannedActivityKeys,
  });
  const plannedKeys = useMemo(() => new Set(plannedQuery.data ?? []), [plannedQuery.data]);
  const isPlanned = (a: FacultyItem): boolean =>
    plan.has(a.activityId) || plannedKeys.has(`${a.featureId}:${a.activityId}`);

  // Every time the wall regains focus (returning from an activity, another tab, or the app coming
  // back) → silently refetch so faculty-side edits (times, status, new activities) show up without
  // a manual pull-to-refresh. Skips the very first focus (the initial mount already fetches).
  useFocusEffect(
    useCallback(() => {
      openedActivityRef.current = false;
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void qc.invalidateQueries({ queryKey: ['activitywall'] });
    }, [qc]),
  );

  // Tab counts (All / To-do / Graded) must REFLECT the active course/type/search filter. When a
  // filter is on, fetch the phase breakdown scoped to that filter (phase:'all' so it's the full
  // breakdown, not just the current tab); otherwise reuse the unfiltered facets. (Bug: counts
  // didn't update with filters.)
  const contentFiltered = courseSel !== 'all' || typeSel !== 'all' || !!debounced;
  const filteredCountsQuery = useQuery({
    queryKey: ['activitywall', 'phaseCounts', semId, courseSel, featureId, debounced],
    queryFn: () =>
      fetchActivityWall({
        phase: 'all',
        page: 1,
        pageSize: 1,
        semesterId: semId,
        courseId,
        misc,
        featureIds: featureId != null ? String(featureId) : undefined,
        search: debounced,
      }),
    enabled: semId != null && contentFiltered,
  });
  const phaseCounts = (contentFiltered ? filteredCountsQuery.data : facetsQuery.data)?.counts
    ?.phase ?? { all: 0, to_do: 0, graded: 0 };
  // The subject-chip "All" shows the UNFILTERED grand total for the semester and must stay STABLE —
  // it must NOT shrink when a subject/type/search filter is picked (only the All/To-do/Graded TAB
  // counts below reflect the active filter). Always from the unfiltered facets query.
  const totalCount = facetsQuery.data?.counts?.phase?.all ?? 0;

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

  // Open the activity in its own flow. Subjective (feature 3), Case Studies
  // (feature 34), and Curiosity Assessment (feature 44) are wired; other
  // features toast until their flows exist.
  const onAction = (a: FacultyItem): void => {
    // Video Assessment (36) — no in-app flow; it's web-only. Any tap (Start/Resume/etc.) shows an
    // OK dialog pointing the student to the web app, instead of the generic "not available" toast.
    if (a.featureId === 36) {
      showAlert(
        'Video Assessments can only be completed on the web app. Please use the web app to attempt and submit this assessment.',
        undefined,
        'Video Assessment',
      );
      return;
    }
    // A submitted case study resolves to "Open" (csSel injects action:'Open') — open it so its own
    // flow resumes to the report (CaseStudyScreen runs studentViewCaseStudies + viewGroupDetails).
    const isCaseStudyOpen = a.featureId === 34 && a.action === 'Open';
    // Projects go through the SAME gate as objective/subjective — a button only navigates when the
    // backend sent a button_phase (Start/Resume/View Results). No project-specific "always open".
    // A submitted Live Survey (10) shows "View Results" with no button_phase (web parity) — let
    // it through to the survey results routing below.
    const surveyResults = a.featureId === 10 && (a.buttonPhase === 'view_results' || a.submitted);
    const actionable = a.buttonPhase != null || isCaseStudyOpen || surveyResults;
    if (!actionable) {
      showToast(a.phaseLabel || a.action);
      return;
    }
    // We're navigating into the activity — refetch the wall on return (status may change).
    openedActivityRef.current = true;
    const viewResults = a.buttonPhase === 'view_results';
    const parent = navigation.getParent() as
      | { navigate: (n: string, p?: unknown) => void }
      | undefined;
    // Mark results seen ONLY when the student is actually in the view_results phase (they have
    // results to see) and hasn't seen them yet — NOT on a fresh Start/Resume tap, where there are
    // no results to mark. (Was firing on any tap of an unseen activity, e.g. entering the adaptive
    // Intro to start the test.)
    if (a.studentPhase === 'view_results' && !a.seenResults)
      void markSeenResults(a.activityId, a.featureId).catch(() => {});
    if (a.featureId === 1) {
      // Objective test. view_results → the results scorecard (gated server-side by the
      // results-release check). Otherwise the answering flow — `buttonPhase` already limited this
      // to start_test/resume_test (activity_phase 'ongoing'); the Intro re-checks server-side.
      if (viewResults) {
        parent?.navigate('assessments', {
          screen: 'ObjectiveResults',
          params: { testId: a.activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        // origin → Submitted's "Back to assessments" returns here (the activity wall).
        params: { kind: 'obj', testId: a.activityId, origin: 'activitywall' },
      });
      return;
    }
    if (a.featureId === 32) {
      // Adaptive (IRT) test. view_results → the ability-model results page; otherwise the
      // adaptive Intro → exam flow. Mirrors the objective (feature 1) + dashboard feature-32 routing.
      if (viewResults) {
        parent?.navigate('assessments', {
          screen: 'AdaptiveResults',
          params: { testId: a.activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        // origin → Submitted's "Back to assessments" returns here (the activity wall).
        params: { kind: 'adp', testId: a.activityId, origin: 'activitywall' },
      });
      return;
    }
    if (a.featureId === 4) {
      // Coding assessment. start/resume → instructions/test flow; view_results → results screen.
      // `attempted` rides along for Instructions — its own getTestDetails call has an
      // `already_started` field, but it's shown up out of sync with this wall's own
      // attempted/button_phase, so Instructions ORs both rather than trusting one alone.
      parent?.navigate('coding-assessment', {
        screen: viewResults ? 'CodingAssessmentResult' : 'CodingAssessmentInstructions',
        params: viewResults
          ? { id: String(a.activityId) }
          : { id: String(a.activityId), attempted: a.attempted },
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
    if (a.featureId === 44) {
      // view_results → straight to the scored breakdown (ResultsScreen calls
      // getCuriosityResults itself and shows its own skeleton while it loads).
      // Otherwise Intro, which reads the real assessment id from route params
      // (see stu-curiosity-assessment's IntroScreen + getAttemptPreview).
      // `attempted` rides along too — Intro's own preview call has no notion
      // of it, but it drives "Start" vs "Resume" on the button there.
      parent?.navigate('stu-curiosity-assessment', {
        screen: viewResults ? 'Results' : 'Intro',
        params: viewResults
          ? { assessmentId: String(a.activityId) }
          : { assessmentId: String(a.activityId), attempted: a.attempted },
      });
      return;
    }
    if (a.featureId === 27) {
      // Projects — the projects detail screen fetches by project_id; the wall's
      // activity_id is the project id for a project activity. Back pops the projects
      // route straight back to the wall (mirrors casestudy/coding/subjective).
      parent?.navigate('projects', {
        screen: 'ProjectsDetail',
        params: { projectId: String(a.activityId) },
      });
      return;
    }
    if (a.featureId === 10) {
      // Live Survey — submitted (or results out) → its results screen, like web's "View Results"
      // (the wall's activity_id is the survey_id).
      if (surveyResults) {
        parent?.navigate('live-survey', {
          screen: 'LiveSurveyResult',
          params: { surveyId: a.activityId, name: a.title, faculty: a.from },
        });
        return;
      }
      // Otherwise join: its code is validated by /live_survey/validateCode, so it must open the
      // Live Survey module (LiveSurveyHome auto-joins with the code). The Live Interactive Teaching
      // JoinSession validates against the live-assessment Lambda, which rejects survey codes.
      parent?.navigate('live-survey', {
        screen: 'LiveSurveyHome',
        params: a.code ? { code: a.code } : undefined,
      });
      return;
    }
    if (a.featureId === 2) {
      // Live Interactive Teaching (2 = live assessment/lesson).
      // A completed live ASSESSMENT with view_results deep-links straight to the standalone
      // results screen — the session is over, so there's nothing to "join". It fetches
      // getLiveAssessmentResult by test_id (= the wall's activity_id).
      if (viewResults) {
        parent?.navigate('live-interactive-teaching', {
          screen: 'LessonResult',
          params: { testId: a.activityId, title: a.title },
        });
        return;
      }
      // Otherwise deep-link into THAT session via its `code` (JoinSession auto-joins); without a
      // code it falls back to the manual code/QR entry.
      parent?.navigate('live-interactive-teaching', {
        screen: 'JoinSession',
        params: a.code ? { code: a.code } : undefined,
      });
      return;
    }
    showToast(`${a.type} isn't available in the app yet`);
  };

  // Mark an Announcement (feature 26) as read — optimistic "Read ✓" now; read status persists via
  // the wall's `seen_results` flag on the next refetch (that's the key the card reads for feature 26).
  const markRead = (a: FacultyItem): void => {
    // Read → show the notification's full view (title + description) in a popup; attachments are
    // NOT shown here (per backend). Mark the notification read via college/markNotificationRead
    // (notification_id = the announcement's activity_id).
    showAlert(
      a.description.trim() || 'No additional details for this notification.',
      undefined,
      a.title,
    );
    setRead((r) => (r.has(a.activityId) ? r : new Set(r).add(a.activityId)));
    void markNotificationRead(a.activityId)
      .then(() => {
        // On success, flip the cached item's read flag (seen_results → isRead) across every wall
        // page so the "Read ✓" is reflected in the DATA immediately and survives until the next
        // refetch — not just the session-local `read` set. Guard non-infinite `activitywall`
        // queries (facets / plannedKeys / phaseCounts) whose data has no `pages`.
        qc.setQueriesData<InfiniteData<{ items: FacultyItem[] }>>(
          { queryKey: ['activitywall'] },
          (data) => {
            if (!data || !('pages' in data)) return data;
            return {
              ...data,
              pages: data.pages.map((pg) => ({
                ...pg,
                items: pg.items.map((it) =>
                  it.activityId === a.activityId ? { ...it, isRead: true, seenResults: true } : it,
                ),
              })),
            };
          },
        );
      })
      .catch(() => {});
  };

  // Persist the activity to My Planner (backend links it via activity_type=feature_id +
  // activity_id, and stamps student_activity_tracker.task_id). Optimistic ✓ only AFTER a
  // 200 — the "Added" pill is session-local for now (survives a restart once the wall's
  // getActivityWall returns task_id).
  const addToPlan = (a: FacultyItem, target: string): void => {
    if (isPlanned(a)) return; // already in the planner → no duplicate insert
    if (!ensureOnline()) return;
    // Clamped to the activity's end — on its last day, 23:59 would be past the close time.
    const { dueISO, bucketHint } = planDeadline(target, a.end);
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
        setPlan((p) => new Set(p).add(a.activityId)); // instant ✓
        // Re-read planner tasks so the ✓ persists across refresh (and other screens see it).
        void qc.invalidateQueries({ queryKey: ['activitywall', 'plannedKeys'] });
        // The Home `tasks_due` KPI (Quick stats' "Due this week") counts this task too — silently
        // refresh it here rather than relying on ROUTE_SECTION's return-to-Home refetch, which
        // only covers going back to Home immediately (else the count stays stale until restart).
        void qc.invalidateQueries({ queryKey: ['dashboard', 'section', 'stats'] });
        void qc.invalidateQueries({ queryKey: ['dashboard', 'section', 'my_planner'] });
        showToast(res.message || 'Added to your plan');
      })
      .catch((e) => {
        if (isOfflineError(e)) return;
        showAlert('Could not add to your plan. Please try again.');
      });
  };

  const loadMore = (): void => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };

  // ── Push-notification focus ───────────────────────────────────────────────────────────────────
  // A tapped activity push that has no direct screen lands here with `focus` → reset to the full
  // (unfiltered) list, find that card (loading up to FOCUS_MAX_PAGES), scroll to it and TAP it
  // programmatically — so the card's own logic runs (case study selection screen, announcement
  // popup + mark-read, "not available yet" toast, …). Not found → just stay on the wall.
  const route = useRoute<RouteProp<ActivitywallStackParamList, 'ActivitywallHome'>>();
  const focus = route.params?.focus;
  const listRef = useRef<FlatList<FacultyItem>>(null);
  const focusTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (focusTapTimer.current) clearTimeout(focusTapTimer.current);
    },
    [],
  );

  // New focus → clear every filter so the search covers the whole current-semester list.
  useEffect(() => {
    if (!focus) return;
    setTab('all');
    setCourseSel('all');
    setTypeSel('all');
    setSearch('');
    setDebounced('');
    if (currentSem > 0) setSemId(currentSem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const focusReady =
    !!focus &&
    tab === 'all' &&
    courseSel === 'all' &&
    typeSel === 'all' &&
    !debounced &&
    semId != null &&
    semId === currentSem;
  useEffect(() => {
    if (!focus || !focusReady) return;
    // Wait for FRESH page(s) — a cached page could carry a stale button_phase for the auto-tap.
    if (query.isPending || query.isFetching) return;
    const idx = items.findIndex(
      (a) => a.featureId === focus.featureId && a.activityId === focus.activityId,
    );
    if (idx < 0) {
      const loadedPages = query.data?.pages.length ?? 0;
      if (query.hasNextPage && loadedPages < FOCUS_MAX_PAGES) {
        void query.fetchNextPage();
        return;
      }
    }
    // Consume the focus (found or not) so a refocus / refetch doesn't re-trigger it.
    (navigation as unknown as { setParams: (p: object) => void }).setParams({ focus: undefined });
    const item = items[idx];
    if (!item) return; // not found → just stay on the wall
    listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.3 });
    if (focusTapTimer.current) clearTimeout(focusTapTimer.current);
    // Timer lives in a ref (not the effect cleanup): consuming the focus above re-runs this effect.
    focusTapTimer.current = setTimeout(() => {
      focusTapTimer.current = null;
      if (item.featureId === 26) markRead(item);
      else onAction(item);
    }, FOCUS_TAP_DELAY_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, focusReady, items, query.isPending, query.isFetching, query.hasNextPage]);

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
            { key: 'all' as const, label: 'All', count: totalCount, sel: 'all' as const },
            ...subjects.map((s) => ({
              key: `s${s.id}`,
              label: s.name.trim(),
              count: s.count,
              sel: s.id,
            })),
            ...(facetsQuery.data?.counts?.misc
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
              // Clear the search. Fire on press-IN + a generous hitSlop so the first tap
              // registers on iOS even while the keyboard is up (a tap-to-release onPress
              // gets swallowed resigning the keyboard). onPress kept for Android/a11y.
              <Touchable
                accessibilityLabel="Clear search"
                hitSlop={12}
                onPressIn={() => setSearch('')}
                onPress={() => setSearch('')}
              >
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
          // Remount per tab so switching tabs resets the scroll to the top (a cached tab
          // otherwise keeps the previous tab's scroll position).
          key={tab}
          ref={listRef}
          data={items}
          keyExtractor={(a) => a.id}
          // Rows vary in height, so scrollToIndex (push focus) can target an unmeasured row: jump
          // near it by the average height, then retry once it's laid out.
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: false,
            });
            setTimeout(
              () =>
                listRef.current?.scrollToIndex({
                  index: info.index,
                  animated: true,
                  viewPosition: 0.3,
                }),
              200,
            );
          }}
          renderItem={({ item }) => (
            <FacultyActivity
              a={item.isRead || read.has(item.activityId) ? { ...item, isRead: true } : item}
              added={isPlanned(item)}
              onAdd={addToPlan}
              onAction={onAction}
              onRead={markRead}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={[styles.feed, { paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
          // Dismiss the search keyboard when tapping a non-interactive spot in the list or on scroll.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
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
