// Student Home — the dashboard LANDING screen (replaced the old DashboardScreen).
// 1:1 from Student_Mobile_HomePage_Updated.html: fixed top bar + scrolling hero, quick
// actions, and the layout-driven sections (pinned Quick stats + the getDashboardLayout
// sections). Data comes from the live Student Dashboard V2 API via useHome(), with a
// per-section fake fallback. As the root screen it owns the Android double-back-to-exit.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { BRAND_LETTER, PRODUCT_NAME } from '@core/config/brandStrings';
import { isModuleEnabled } from '@core/config/env';
import { mirrorFeature, useDoubleBackExit, useFeature } from '@core/hooks';
import { ensurePushDeviceSynced } from '@core/push';
import { ensureOnline, showAlert, showConfirm, showToast, withLoader } from '@core/utils';
import { DeadlineChooser, planDeadline } from '@modules/activitywall';
import { selectAuthProfile, useLogout } from '@modules/auth';
import { useCodingChallengeCard } from '@modules/challenges';
import {
  CourseRegistrationSection,
  refreshCourseRegistration,
  useCourseRegistrationClosed,
} from '@modules/course-registration';
import { feedbackParamsForCard, useOpenFeedback } from '@modules/feedbacks';
import { plannerApi } from '@modules/planner';

import {
  ChallengeSection,
  PersonalitySection,
  PlanSection,
  SurveySection,
} from '../components/HomeSections';
import {
  GamesSection,
  InsightsSection,
  KnowledgeSection,
  PeersSection,
  WellbeingSection,
} from '../components/HomeSections2';
import { SectionSkeleton } from '../components/HomeSkeleton';
import { NavDrawer } from '../components/NavDrawer';
import { FALLBACK_STUDENT } from '../services/dashboardApi';
import { dashboardRemote } from '../services/dashboardRemote';
import { GradientFill, HexDecor, Ring, SubHead } from '../components/primitives';
import {
  dashboardKeys,
  useChallenge,
  useCourses,
  useDashboardLayout,
  useFaculty,
  useGames,
  useInsights,
  useKnowledge,
  useLive,
  usePeers,
  usePlanner,
  useStats,
  useTimetable,
  useWellness,
} from '../hooks/useDashboard';
import { Icon, type IconProps } from '../Icons';
import { C, FONTS, ST, T, type Tone } from '../theme';
import type { Course, FacultyItem, Kpi } from '../types';

type IconCmp = (p: IconProps) => JSX.Element;

// Root-stack route names for the modules we can navigate to (others → toast).
const ROUTE: Record<string, string> = {
  course: 'course',
  timetable: 'timetable',
  planner: 'planner',
  challenges: 'challenges',
  discussions: 'discussions',
  wall: 'activitywall',
  around: 'around',
  personality: 'personality',
  projects: 'projects',
  attendance: 'attendance',
  gocode: 'gocode',
  playground: 'playground',
  catchup: 'catchup',
  outcomes: 'outcomes',
  quizzes: 'practice-tests',
  profile: 'profile',
  help: 'help',
  mentoring: 'mentoring',
  // "Join code" quick action + the Engage "Live interactive learning" drawer item open Live
  // Interactive Teaching at its JoinSession (code/QR entry). There's no direct-to-lobby deep link:
  // the lobby/live screens need a validated session (LiveJoinParams from validateCode), so the
  // entered code — not the menu item — decides survey vs. class (via test_type).
  // ('live-survey' is intentionally NOT mapped → it shows a "coming soon" toast.)
  join: 'live-interactive-teaching',
  'live-interactive': 'live-interactive-teaching',
  // Live Class (feature 28 — Meet / Teams / Zoom). Mapped only for brands that ship the module;
  // otherwise the drawer item keeps its "coming soon" toast.
  ...(isModuleEnabled('live-class') ? { 'live-class': 'live-class' } : {}),
};

// Which Home section(s) a visit to a given target can change → refetched (silently) ONLY
// when the student comes back from that specific target. Targets not listed here (personality,
// projects, profile, …) have no matching Home section, so returning refetches nothing.
const ROUTE_SECTION: Record<string, string[]> = {
  // Adding/completing a task in the planner changes both the planner list AND the `tasks_due`
  // KPI in the stats row → refetch both silently on return (else the count stayed stale until
  // the app was restarted).
  planner: ['my_planner', 'stats'],
  wall: ['faculty_feed', 'live_activity'],
  challenges: ['challenges'],
  timetable: ['today_timetable'],
  course: ['my_courses'],
  around: ['around_you'],
};

// Feature flags for not-yet-built modules — HIDDEN (not deleted) until the endpoint/module lands.
// Flip to true to bring them back.
const SHOW_POINTS: boolean = false; // header points/XP pill (gamification module — future)
const SHOW_COMING_SOON_ACTIONS: boolean = false; // quick actions marked `m` (Ask AI)
// Home sections HIDDEN (not deleted). Their render code stays in renderSection; remove a key
// here to bring the section back. play_learn/around_you: mobile-only, not on web.
// wellness_checkin ("How are you doing?") + personality: hidden per request.
const HIDDEN_SECTIONS = new Set([
  'play_learn',
  'around_you',
  'wellness_checkin',
  'personality',
  'live_activity',
]);

// Quick actions. Items marked `m` are placeholders for future modules — hidden while
// SHOW_COMING_SOON_ACTIONS is false; when the real module exists, drop `m` and it links via go(k).
const QUICK: { label: string; icon: IconCmp; k: string; m?: string }[] = [
  { label: 'Ask AI', icon: Icon.sparkles, k: 'ai', m: 'Ask AI tutor — coming soon' },
  { label: 'Join code', icon: Icon.chat, k: 'join' },
  { label: 'Timetable', icon: Icon.calendar, k: 'timetable' },
  { label: 'Planner', icon: Icon.list, k: 'planner' },
  { label: 'Discussions', icon: Icon.chat, k: 'discussions' },
  { label: 'Challenges', icon: Icon.flame, k: 'challenges' },
];

const toneFor = (accent?: 'orange' | 'teal'): Tone => (accent === 'teal' ? C.teal : C.orange);

// First two initials of a name → avatar text (e.g. "Aarav Menon" → "AM").
const initialsOf = (name?: string): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
// The backend `section` may already include the word "Section" (e.g. "Section A") — don't
// prepend another. Match "section" ANYWHERE (not just at the start), else it double-prefixes
// values like "A Section" / "CSE - Section A" → "Section … Section …".
const sectionLabel = (section: string): string => {
  const s = section.trim();
  return /section/i.test(s) ? s : `Section ${s}`;
};

// Sections that can be hidden/re-added in Customize (the API-backed, layout-tracked ones).
// `stats` is intentionally absent — it's pinned at the top and not customizable (backend rule).
const ADDABLE = [
  'wellness_checkin',
  'live_activity',
  'today_timetable',
  'faculty_feed',
  'challenges',
  'my_planner',
  'my_courses',
  'insights_actions',
  'play_learn',
  'knowledge_bytes',
  'around_you',
];
const SECTION_TITLES: Record<string, string> = {
  stats: 'Quick stats',
  wellness_checkin: 'How are you doing?',
  personality: 'Personality',
  live_activity: 'Live activity',
  today_timetable: "Today's timetable",
  faculty_feed: 'From your Faculty',
  challenges: 'Challenges',
  my_planner: 'My planner',
  my_courses: 'My courses',
  insights_actions: 'Insights & actions',
  play_learn: 'Play & learn',
  knowledge_bytes: 'Knowledge bytes',
  around_you: 'Around you',
};
// (resume / "Continue learning" removed from the dashboard — it lives on the course page now.)

export const HomeScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  // Layout first — decides section order/visibility. The skeleton waits only on THIS.
  const layoutQ = useDashboardLayout();
  // Student identity comes from the auth session (already fetched via getProfile at login /
  // bootstrap and stored in Redux) — no extra getProfile call. Only gamification is faked.
  const authProfile = useSelector(selectAuthProfile);
  // Register this device's FCM token with the backend (addPushDevice). The dashboard is the single
  // sync point; the helper hits the API only when there's something new (first sync / rotated token
  // / different user) and is a silent no-op otherwise. Runs on every focus so a token that arrives
  // or rotates later gets picked up.
  useFocusEffect(
    useCallback(() => {
      void ensurePushDeviceSynced(authProfile?.user_id ?? 0);
    }, [authProfile?.user_id]),
  );
  // Root/landing screen → Android "press back again to exit" (no-op on iOS).
  useDoubleBackExit();
  const [drawer, setDrawer] = useState(false);
  const [customize, setCustomize] = useState(false);
  // Local override of the server order while customizing (null = use the fetched order).
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const logout = useLogout();

  // Section order from the layout, and a per-section query for each. Every section (stats +
  // live_activity included) fetches once the layout settles, so all their queryFns fire in the
  // same tick and the getDashboardSectionV2 coalescer merges them into one combined request.
  // Only my_courses rides its own parallel call (see dashboardRemote).
  const order: string[] = layoutQ.data?.order ?? [];
  const defaultOrder: string[] = layoutQ.data?.defaultOrder ?? [];
  const has = (k: string): boolean => order.includes(k);
  const statsQ = useStats(!layoutQ.isPending);
  // Attendance runtime gate. The stats query owns the flag (attendance_enabled → attendanceEnabled);
  // mirror it to storage on every success so it's readable app-wide + offline, and read the
  // resolved value (mirror ?? brand default) via useFeature everywhere attendance UI is gated.
  useEffect(() => {
    if (statsQ.data) mirrorFeature('attendance', statsQ.data.attendanceEnabled);
  }, [statsQ.data]);
  const attendanceOn = useFeature('attendance');
  const liveQ = useLive(has('live_activity'));
  const timetableQ = useTimetable(has('today_timetable'));
  const facultyQ = useFaculty(has('faculty_feed'));
  // Native (iOS) feedback flows — Feedback / Unit / Subject Feedback cards open directly.
  const { openFeedback } = useOpenFeedback();
  const challengeQ = useChallenge(has('challenges'));
  // The weekly coding card comes from the CHALLENGES module's own endpoint, not from the
  // dashboard's `challenges` section: that payload carries no assignment id to open and
  // still reports the pre-handoff 80 XP. Shares the hub's query key, so this fetch warms
  // the cache the Challenges screen then reads instantly.
  const { card: codingCard, codingEnabled } = useCodingChallengeCard(has('challenges'));
  const plannerQ = usePlanner(has('my_planner'));
  const coursesQ = useCourses(has('my_courses'));
  const insightsQ = useInsights(has('insights_actions'));
  const gamesQ = useGames(has('play_learn'));
  const knowledgeQ = useKnowledge(has('knowledge_bytes'));
  const peersQ = usePeers(has('around_you'));
  // wellness_checkin: fetched (so it joins the combined call) whenever it's in the user_layout,
  // but intentionally NOT assigned/rendered — it stays in HIDDEN_SECTIONS. The data is cached,
  // ready for when it's un-hidden later (remove it from HIDDEN_SECTIONS then; no API change).
  useWellness(has('wellness_checkin'));

  // "Add to Planner" on faculty-feed cards — mirrors the Activity Wall. The persistent ✓ comes
  // from the faculty_feed payload's `in_planner` (no separate getTasksData call); the session-
  // local set gives the instant ✓ right after tapping + (before the next faculty_feed refetch).
  const [facPlan, setFacPlan] = useState<Set<number>>(new Set());
  const isFacPlanned = (a: FacultyItem): boolean =>
    a.activityId != null && (a.inPlanner === true || facPlan.has(a.activityId));

  // Drag-to-refresh — re-fetch the layout (order can change) plus every currently-enabled
  // section, same "one gesture, everything current" behaviour as the Activity Wall's
  // Coming back out of the native course-registration flow: the student may have just
  // enrolled. The WINDOW rides on statsQ (same response), and the enrolment doc + subject
  // list are Firestore reads owned by that module — so refresh both.
  useCourseRegistrationClosed(() => {
    void statsQ.refetch();
    void refreshCourseRegistration();
  });

  // RefreshControl. Sections gated off by the layout (has(k) === false) are cheap no-ops.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void Promise.allSettled([
      layoutQ.refetch(),
      statsQ.refetch(),
      liveQ.refetch(),
      timetableQ.refetch(),
      facultyQ.refetch(),
      challengeQ.refetch(),
      plannerQ.refetch(),
      coursesQ.refetch(),
      insightsQ.refetch(),
      gamesQ.refetch(),
      knowledgeQ.refetch(),
      peersQ.refetch(),
      // Course registration owns its own queries (window + enrolment), so they are not
      // in the list above. Without this a pull refreshed everything EXCEPT the
      // registration card, which then kept rendering a window the backend had changed.
      refreshCourseRegistration(),
    ]).finally(() => setRefreshing(false));
  }, [
    layoutQ,
    statsQ,
    liveQ,
    timetableQ,
    facultyQ,
    challengeQ,
    plannerQ,
    coursesQ,
    insightsQ,
    gamesQ,
    knowledgeQ,
    peersQ,
  ]);

  // Returning to Home → silently refetch ONLY the section(s) for wherever the student just
  // went (marked in `pendingRef` when navigating away — see `go`/`openActivity`). So opening
  // the Planner refetches only `my_planner`; the Activity Wall / an activity refetches only
  // the faculty feed; an OS-level tab-back (no in-app navigation) refetches nothing. Silent
  // (stale-while-revalidate → no loader flicker); mounted sections only.
  const qc = useQueryClient();
  const pendingRef = useRef<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      const pending = pendingRef.current;
      if (pending.size === 0) return;
      pending.forEach((k) => void qc.invalidateQueries({ queryKey: dashboardKeys.section(k) }));
      pending.clear();
    }, [qc]),
  );

  // Same confirm dialog as the existing dashboard's Log out.
  const confirmLogout = (): void =>
    showConfirm({
      title: 'Log out',
      message: 'Do you want to logout?',
      confirmText: 'Logout',
      cancelText: 'Close',
      destructive: true,
      onConfirm: () => void logout(),
    });

  // Navigate to a real module if we have one, else toast. Mark the section(s) that target
  // can change so they refetch (only) when the student returns to Home.
  const go = (target: string, msg?: string): void => {
    const route = ROUTE[target];
    if (route) {
      (ROUTE_SECTION[target] ?? []).forEach((k) => pendingRef.current.add(k));
      (navigation.getParent() as { navigate: (n: string) => void } | undefined)?.navigate(route);
    } else showToast(msg ?? 'Coming soon');
  };

  // Tapping a course card → open THAT course's detail screen directly (not the course list).
  // Pass college_account_id when the course has one, omit it otherwise — the detail endpoints
  // accept both (getStudyContent is gated on the account, so accountless courses don't error).
  const openCourse = (c: Course): void => {
    pendingRef.current.add('my_courses');
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('course', {
      screen: 'CourseDetail',
      params: {
        csmId: c.csmId,
        sectionId: c.sectionId,
        accountId: c.accountId || undefined,
        accountIds: c.accountIds,
        name: c.name,
        faculty: c.facultyNames || c.faculty || undefined,
        completionPct: c.progress,
      },
    });
  };

  // Insight "Start catch-up" (dest 'improve') → open the catch-up topic picker PRE-SELECTED
  // with the card's topics. Per the close-the-loop contract this is NOT an auto-build: the
  // student confirms/edits, then the picker calls POST /buildTrack with `source_card_id` =
  // this card, which links the card to the track it produced. The card then leaves the deck,
  // so mark the section for the silent refetch on return.
  const openInsightImprove = (
    csm: number,
    topics: { code: string; name: string; type?: string }[],
    cardId: number,
  ): void => {
    pendingRef.current.add('insights_actions');
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('catchup', {
      screen: 'CatchupHome',
      params: { buildCsm: csm, buildTopics: topics, buildCardId: cardId },
    });
  };

  // Insight with mode:'resume' → a live catch-up track already covers this card's topics.
  // Open that track directly instead of routing to a build (close-the-loop dedup).
  const openInsightResume = (trackId: number): void => {
    pendingRef.current.add('insights_actions');
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('catchup', { screen: 'TrackRunner', params: { trackId } });
  };

  // Insight "Start practice" (dest 'practice') → the Quizzes & tests hub with that subject
  // pre-selected (like web's /practice/quizzes?csm=…).
  const openInsightPractice = (csm: number): void => {
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('practice-tests', { screen: 'PracticeHome', params: { csm } });
  };

  // Insight dest 'course_insights' / 'course_study' → the catch-up Course-insights tab for
  // that subject (passes only the csm — no getCourses/course-list call).
  const openInsightInsights = (csm: number): void => {
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('catchup', { screen: 'CatchupHome', params: { insightsCsm: csm } });
  };

  // "Solve now" on the daily challenge → open the aptitude question directly (not the hub).
  const openDailyChallenge = (): void => {
    pendingRef.current.add('challenges');
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('challenges', { screen: 'AptitudeSolve' });
  };

  /** Weekly coding challenge → straight into the solve screen for THAT assignment.
   *  `codingChallengeId` is the assignment id (`coding_challenge.id`), which is exactly
   *  what the detail + submit endpoints take. */
  const openCodingChallenge = (codingChallengeId: number): void => {
    pendingRef.current.add('challenges');
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('challenges', { screen: 'CodingSolve', params: { codingChallengeId } });
  };

  // Weekly-goal edit (pencil) → open the Planner on its Weekly-goals tab. Editing a goal changes
  // the planner section + stats, so mark them for the silent refetch on return.
  const openPlannerGoals = (): void => {
    (ROUTE_SECTION.planner ?? []).forEach((k) => pendingRef.current.add(k));
    (
      navigation.getParent() as { navigate: (n: string, p?: unknown) => void } | undefined
    )?.navigate('planner', { screen: 'PlannerHome', params: { tab: 'goals' } });
  };

  // Add a faculty-feed activity to My Planner (same flow as the wall's + button): create a real
  // planner task from the chosen deadline, mark ✓, and silently refetch the planner + stats.
  const addFacultyToPlan = (a: FacultyItem, target: string): void => {
    const activityId = a.activityId;
    const activityType = a.featureId;
    if (activityId == null || activityType == null || isFacPlanned(a)) return;
    if (!ensureOnline()) return;
    // `endTime` is the raw activity end ("YYYY-MM-DD HH:MM:SS"); a target deadline never goes
    // past it (the wall's + button behaves the same).
    const { dueISO, bucketHint } = planDeadline(target, a.endTime);
    void withLoader('Adding…', () =>
      plannerApi.insertTask({
        title: a.title.slice(0, 250),
        dueDatetime: dueISO,
        timeOfDay: null,
        bucketHint,
        activityType,
        activityId,
      }),
    )
      .then((res) => {
        setFacPlan((p) => new Set(p).add(activityId));
        void qc.invalidateQueries({ queryKey: dashboardKeys.section('my_planner') });
        void qc.invalidateQueries({ queryKey: dashboardKeys.section('stats') });
        showToast(res.message || 'Added to your plan');
      })
      .catch((e) => {
        if (isOfflineError(e)) return;
        showAlert('Could not add to your plan. Please try again.');
      });
  };

  // Open a URL in the in-app WebView (same root route the login Terms/Privacy uses).
  const openWeb = (title: string, url: string): void => {
    if (!ensureOnline()) return;
    (
      navigation.getParent() as
        | { navigate: (n: string, p: { title: string; url: string }) => void }
        | undefined
    )?.navigate('WebView', { title, url });
  };

  // Open an activity straight in its own flow (mirrors the Activity Wall): Subjective
  // (feature 3) → the subjective test; Case Studies (feature 34) → the case-study flow.
  // Anything else (or missing ids) falls back to the full Activity Wall list.
  const openActivity = (
    activityId?: number,
    featureId?: number,
    action?: string,
    item?: FacultyItem,
  ): void => {
    // Video Assessment (36) — no in-app flow; it's web-only. Any tap shows an OK dialog pointing
    // the student to the web app, matching the Activity Wall + Course Detail behaviour.
    if (featureId === 36) {
      showAlert(
        'Video Assessments can only be completed on the web app. Please use the web app to attempt and submit this assessment.',
        undefined,
        'Video Assessment',
      );
      return;
    }
    // Non-actionable states (backend button_phase was null → these labels): don't navigate into
    // the flow — e.g. an already-Submitted test must NOT re-open the answering screen, and a
    // missed activity has no results to view. Just toast.
    if (action === 'Submitted' || action === 'Upcoming' || action === 'Missed') {
      showToast(action);
      return;
    }
    const parent = navigation.getParent() as
      | { navigate: (n: string, p?: unknown) => void }
      | undefined;
    // Opening / finishing / viewing an activity can change the faculty feed + live activity
    // (status, "new result" badge) → refetch those when the student returns.
    pendingRef.current.add('faculty_feed');
    pendingRef.current.add('live_activity');
    const wantsResult = action === 'View Result' || action === 'Review';
    // Mark the result as seen (clears the "new result" badge) — mirrors the Activity Wall,
    // which calls this on every "View Result" tap. Fire-and-forget for any feature.
    if (activityId && featureId != null && wantsResult)
      void dashboardRemote
        .markSeenResults({ activity_id: activityId, feature_id: featureId })
        .catch(() => {});
    if (activityId && featureId === 1) {
      // Objective test. View Result/Review → the results scorecard (server-gated by the
      // results-release check); else the answering flow (Intro gates Start on test_status).
      if (wantsResult) {
        parent?.navigate('assessments', {
          screen: 'ObjectiveResults',
          params: { testId: activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        // origin → Submitted's "Back to assessments" returns here (the dashboard).
        params: { kind: 'obj', testId: activityId, origin: 'dashboard' },
      });
      return;
    }
    if (activityId && featureId === 32) {
      // Adaptive (IRT) test. View Result → the adaptive results; else the Intro → runner.
      if (wantsResult) {
        parent?.navigate('assessments', {
          screen: 'AdaptiveResults',
          params: { testId: activityId },
        });
        return;
      }
      parent?.navigate('assessments', {
        screen: 'AssessmentsIntro',
        params: { kind: 'adp', testId: activityId, origin: 'dashboard' },
      });
      return;
    }
    if (activityId && featureId === 4) {
      // Coding assessment. Result on View/Review, else the instructions/test flow.
      parent?.navigate('coding-assessment', {
        screen: wantsResult ? 'CodingAssessmentResult' : 'CodingAssessmentInstructions',
        params: { id: String(activityId) },
      });
      return;
    }
    if (activityId && featureId === 3) {
      parent?.navigate('subjective', {
        screen: 'Subjective',
        params: { questionnaireId: activityId, view: wantsResult ? 'result' : undefined },
      });
      return;
    }
    if (activityId && featureId === 34) {
      // Pass the SAME params the Activity Wall does (selection window + start/end) so the case-study
      // flow gates pre-start screens identically from the Dashboard and the Wall.
      parent?.navigate('casestudy', {
        screen: 'CaseStudy',
        params: {
          assignmentId: activityId,
          selectionStart: item?.selectionStart ?? null,
          selectionEnd: item?.selectionEnd ?? null,
          startTime: item?.startTime ?? null,
          endTime: item?.endTime ?? null,
        },
      });
      return;
    }
    if (activityId && featureId === 27) {
      // Projects — the detail screen fetches by project_id; the activity_id is the
      // project id. Back pops the projects route straight back to the dashboard.
      parent?.navigate('projects', {
        screen: 'ProjectsDetail',
        params: { projectId: String(activityId) },
      });
      return;
    }
    if (activityId && featureId === 44) {
      // Curiosity assessment — was missing here, so it fell through to `go('wall')` below
      // (unlike the Activity Wall / Course Detail cards, which already deep-link). Mirrors
      // those: View Result → Results, else Intro (which reads the real assessment id).
      parent?.navigate('stu-curiosity-assessment', {
        screen: wantsResult ? 'Results' : 'Intro',
        // The card's own "Resume" label tells Intro the attempt is already under way.
        params: wantsResult
          ? { assessmentId: String(activityId) }
          : { assessmentId: String(activityId), attempted: action === 'Resume' },
      });
      return;
    }
    if (activityId && featureId === 28 && isModuleEnabled('live-class')) {
      // Live Class → the class detail (Join lives there), same as the Activity Wall.
      parent?.navigate('live-class', {
        screen: 'LiveClassDetail',
        params: { liveClassId: activityId },
      });
      return;
    }
    // Feedback cards (6 General, 7 Unit, 8 Subject) → the ported native flow, same as the
    // Activity Wall. ⚠️ PLATFORM: iOS-only; on Android useOpenFeedback shows the
    // "isn't available" toast. The flow is a native modal, so Home never loses focus and
    // `pendingRef` never fires — refetch the feed on close instead.
    const feedbackParams = item ? feedbackParamsForCard({ ...item, featureId, activityId }) : null;
    if (feedbackParams) {
      void openFeedback(feedbackParams, {
        onClosed: () => void facultyQ.refetch(),
      });
      return;
    }
    go('wall');
  };

  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const nowMin = hr * 60 + now.getMinutes();

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + 9 }]}>
      <Touchable accessibilityLabel="Menu" onPress={() => setDrawer(true)} style={styles.iconBtn}>
        <Icon.menu size={19} color="#fff" />
      </Touchable>
      <View style={styles.brand}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoLetter}>{BRAND_LETTER}</Text>
        </View>
        <Text style={styles.appName}>{PRODUCT_NAME}</Text>
      </View>
      <View style={{ flex: 1 }} />
      <Touchable
        accessibilityLabel="Customize home"
        onPress={() => setCustomize((c) => !c)}
        style={[styles.iconBtn, customize ? styles.iconBtnActive : null]}
      >
        <Icon.grid size={17} color={customize ? C.orange.ink : '#fff'} />
      </Touchable>
      <Touchable
        accessibilityLabel="Notifications"
        onPress={() => showToast('Notifications — coming soon')}
        style={styles.iconBtn}
      >
        <Icon.bell size={17} color="#fff" />
      </Touchable>
    </View>
  );

  // NO full-screen skeleton: the header (greeting), quick actions and pinned Quick stats render
  // immediately (identity is already in the session from login, stats loads first). Only the
  // layout-driven sections BELOW show skeletons — a placeholder set while the layout loads, then
  // each real section skeletons its own data.
  const layoutPending = layoutQ.isPending;

  // Header identity from the auth-session profile (ProfileData). xp/level/streak/rank have no
  // endpoint yet, so they stay on the fake base. Falls back to base until the session loads.
  const baseStudent = FALLBACK_STUDENT;
  const student = authProfile
    ? {
        ...baseStudent,
        name: authProfile.name || baseStudent.name,
        first: (authProfile.name || baseStudent.name).trim().split(/\s+/)[0] || baseStudent.first,
        avatar: initialsOf(authProfile.name) || baseStudent.avatar,
        photo: authProfile.profile_pic || null,
        program:
          [authProfile.course_title, authProfile.department_full || authProfile.department]
            .filter(Boolean)
            .join(' · ') || baseStudent.program,
        meta:
          [
            authProfile.semester ? `Semester ${authProfile.semester}` : '',
            authProfile.section ? sectionLabel(authProfile.section) : '',
          ]
            .filter(Boolean)
            .join(' · ') || baseStudent.meta,
        roll: authProfile.roll_number || baseStudent.roll,
      }
    : baseStudent;

  // ── Customize: order is server-driven; edits persist via updateDashboardLayout ──
  const effectiveOrder = localOrder ?? order;
  const hiddenSections = ADDABLE.filter(
    (k) => !effectiveOrder.includes(k) && !HIDDEN_SECTIONS.has(k),
  );
  // Only the API-backed (ADDABLE) sections go to the backend — app-only keys (personality /
  // resume) aren't registered server-side, so sending them would 404.
  const persistReorder = (arr: string[]): void => {
    const sections = arr
      .filter((k) => ADDABLE.includes(k))
      .map((k, i) => ({ section_key: k, display_order: i + 1 }));
    void dashboardRemote
      .updateLayout({
        dashboard_type: 'student_home',
        op: 'reorder',
        device_type: 'mobile',
        sections,
      })
      .catch(() => {});
  };
  const moveSection = (key: string, dir: -1 | 1): void => {
    const arr = effectiveOrder.slice();
    const i = arr.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    setLocalOrder(arr);
    persistReorder(arr);
  };
  const hideSection = (key: string): void => {
    // Confirm before removing a section from the home layout.
    const title = SECTION_TITLES[key] ?? sectionLabel(key);
    showConfirm({
      title: 'Remove section',
      message: `Remove "${title}" from your home?`,
      confirmText: 'Remove',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: () => {
        setLocalOrder(effectiveOrder.filter((k) => k !== key));
        // Only layout-tracked sections persist server-side; app-only keys aren't registered.
        if (!ADDABLE.includes(key)) return;
        void dashboardRemote
          .updateLayout({ dashboard_type: 'student_home', op: 'remove', section_key: key })
          .catch(() => {});
      },
    });
  };
  const addSection = (key: string): void => {
    setLocalOrder([...effectiveOrder, key]);
    if (!ADDABLE.includes(key)) return;
    void dashboardRemote
      .updateLayout({ dashboard_type: 'student_home', op: 'add', section_key: key })
      .catch(() => {});
  };
  // Restore the server default layout (no `reset` op exists, so reconcile via add/remove/
  // reorder over the API-backed sections): re-add any default section currently hidden, remove
  // any extra, then reorder to the default. App-only keys are positioned locally only.
  const resetHome = (): void => {
    setLocalOrder(defaultOrder);
    const defServer = defaultOrder.filter((k) => ADDABLE.includes(k));
    const curServer = effectiveOrder.filter((k) => ADDABLE.includes(k));
    const toAdd = defServer.filter((k) => !curServer.includes(k));
    const toRemove = curServer.filter((k) => !defServer.includes(k));
    void (async () => {
      try {
        for (const k of toAdd) {
          await dashboardRemote.updateLayout({
            dashboard_type: 'student_home',
            op: 'add',
            section_key: k,
          });
        }
        for (const k of toRemove) {
          await dashboardRemote.updateLayout({
            dashboard_type: 'student_home',
            op: 'remove',
            section_key: k,
          });
        }
        await dashboardRemote.updateLayout({
          dashboard_type: 'student_home',
          op: 'reorder',
          device_type: 'mobile',
          sections: defServer.map((k, i) => ({ section_key: k, display_order: i + 1 })),
        });
      } catch {
        /* best-effort; the optimistic local order already updated the UI */
      }
    })();
    showToast('Home reset to default');
  };

  // Render one section by its layout `section_key`. Each reads its OWN query — while pending it
  // shows a per-section loader (<SectionPending>); app-only sections (wellbeing / personality)
  // have no query and render instantly.
  const renderSection = (key: string): JSX.Element | null => {
    switch (key) {
      case 'stats':
        if (statsQ.isPending) return <SectionSkeleton sectionKey="stats" />;
        if (!statsQ.data?.kpis.length) return null;
        return (
          <View>
            <SubHead label="Quick stats" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.kpiRow}
            >
              {statsQ.data.kpis.map((k, i) => (
                <KpiCard key={i} k={k} />
              ))}
            </ScrollView>
          </View>
        );
      case 'wellness_checkin':
        return <WellbeingSection first={student.first} go={go} />;
      case 'personality':
        return <PersonalitySection go={go} />;
      case 'live_activity':
        // Optional banner — no loader; renders null until live data arrives (or if none).
        return (
          <SurveySection
            live={liveQ.data ?? null}
            go={go}
            onOpen={() =>
              liveQ.data && openActivity(liveQ.data.activityId, liveQ.data.featureId, 'Start')
            }
          />
        );
      case 'today_timetable': {
        // Gated on the same attendance flag as the attendance stat — no attendance, no timetable.
        // `attendanceOn` = resolved (mirror ?? brand default), so it holds a sensible value even
        // before stats load.
        if (!attendanceOn) return null;
        if (timetableQ.isPending || !timetableQ.data)
          return <SectionSkeleton sectionKey="today_timetable" />;
        const today = timetableQ.data;
        const ongoing = today.find(
          (c) => nowMin >= c.start && nowMin <= c.start + (c.mode === 'Lab' ? 100 : 50),
        );
        const focus = ongoing ?? today.find((c) => c.start > nowMin) ?? today[0];
        // No confirmed class for today → show the empty card (matches web), not a blank gap.
        if (!focus)
          return (
            <View>
              <SubHead label="Up next" action="Timetable" onAction={() => go('timetable')} />
              <View style={styles.emptyCard}>
                <Icon.calendar size={22} color={T.mutedSoft} />
                <Text style={styles.emptyText}>No classes scheduled for today</Text>
              </View>
            </View>
          );
        const minsTo = focus.start - nowMin;
        const countdown = ongoing
          ? 'Happening now'
          : minsTo <= 0
            ? 'Earlier today'
            : minsTo < 60
              ? `in ${minsTo} min`
              : `in ${Math.floor(minsTo / 60)}h ${minsTo % 60 > 0 ? `${minsTo % 60}m` : ''}`.trim();
        const modeTone = focus.mode === 'Lab' ? C.teal : C.orange;
        const modeChipFg = focus.mode === 'Tutorial' ? ST.warning : modeTone.ink;
        const modeChipBg =
          focus.mode === 'Lab'
            ? C.teal.soft
            : focus.mode === 'Tutorial'
              ? ST.warningSoft
              : C.orange.soft;
        return (
          <View>
            <SubHead label="Up next" action="Timetable" onAction={() => go('timetable')} />
            <Touchable
              accessibilityLabel={focus.course}
              onPress={() => go('timetable')}
              style={styles.card}
            >
              <View style={styles.upnextRow}>
                <View style={styles.upnextTime}>
                  <Text style={styles.upnextStart}>{focus.time}</Text>
                  <Text style={styles.upnextEnd}>{focus.end}</Text>
                </View>
                <View style={styles.upnextDivider} />
                <View style={styles.upnextMid}>
                  <Text style={styles.upnextCourse} numberOfLines={1}>
                    {focus.course}
                  </Text>
                  <View style={styles.upnextMeta}>
                    <Text
                      style={[styles.modeChip, { color: modeChipFg, backgroundColor: modeChipBg }]}
                    >
                      {focus.mode}
                    </Text>
                    <View style={styles.roomRow}>
                      <Icon.flag size={11} color={T.mutedSoft} />
                      <Text style={styles.roomText} numberOfLines={1}>
                        {focus.room}
                      </Text>
                    </View>
                  </View>
                </View>
                <Text
                  style={[
                    styles.countdown,
                    {
                      color: ongoing ? ST.success : C.orange.ink,
                      backgroundColor: ongoing ? ST.successSoft : C.orange.soft,
                    },
                  ]}
                >
                  {countdown}
                </Text>
              </View>
            </Touchable>
          </View>
        );
      }
      case 'faculty_feed': {
        if (facultyQ.isPending) return <SectionSkeleton sectionKey="faculty_feed" />;
        if (!facultyQ.data?.length) return null;
        const faculty = facultyQ.data;
        return (
          <View>
            <SubHead label="From your Faculty" action="See all" onAction={() => go('wall')} />
            <View style={{ gap: 9 }}>
              {faculty.slice(0, 4).map((a) => (
                <FacultyCard
                  key={a.id}
                  a={a}
                  onPress={() => openActivity(a.activityId, a.featureId, a.action, a)}
                  added={isFacPlanned(a)}
                  onAdd={addFacultyToPlan}
                />
              ))}
            </View>
            <Touchable
              accessibilityLabel="View all activities"
              onPress={() => go('wall')}
              style={styles.facMoreBtn}
            >
              <Text style={styles.facMoreText}>View all {faculty.length} activities</Text>
              <Icon.arrowRight size={12} color={T.mutedSoft} />
            </Touchable>
          </View>
        );
      }
      case 'challenges':
        if (challengeQ.isPending) return <SectionSkeleton sectionKey="challenges" />;
        if (!challengeQ.data) return null;
        return (
          <ChallengeSection
            challenge={challengeQ.data}
            go={go}
            onSolve={openDailyChallenge}
            coding={codingCard}
            codingEnabled={codingEnabled}
            onSolveCoding={openCodingChallenge}
          />
        );
      case 'my_planner':
        if (plannerQ.isPending) return <SectionSkeleton sectionKey="my_planner" />;
        if (!plannerQ.data) return null;
        return <PlanSection plan={plannerQ.data} go={go} onEditGoal={openPlannerGoals} />;
      case 'my_courses': {
        if (coursesQ.isPending) return <SectionSkeleton sectionKey="my_courses" />;
        if (!coursesQ.data?.length) return null;
        const courses = coursesQ.data;
        return (
          <View>
            <SubHead label="Your courses" action="See all" onAction={() => go('course')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.courseRow}
            >
              {courses.map((c, i) => (
                <CourseCard
                  // code can repeat across courses (backend returns dup codes) — combine with
                  // the index so the React key stays unique. (fixes "duplicate key" warning)
                  key={`${c.code}-${i}`}
                  c={c}
                  tone={i % 2 === 0 ? C.orange : C.teal}
                  onPress={() => openCourse(c)}
                />
              ))}
            </ScrollView>
          </View>
        );
      }
      case 'insights_actions':
        if (insightsQ.isPending || !insightsQ.data)
          return <SectionSkeleton sectionKey="insights_actions" />;
        return (
          <InsightsSection
            deck={insightsQ.data}
            go={go}
            onImprove={openInsightImprove}
            onResumeTrack={openInsightResume}
            onPractice={openInsightPractice}
            onInsights={openInsightInsights}
          />
        );
      case 'play_learn':
        if (gamesQ.isPending) return <SectionSkeleton sectionKey="play_learn" />;
        if (!gamesQ.data?.length) return null;
        return <GamesSection games={gamesQ.data} go={go} />;
      case 'knowledge_bytes':
        if (knowledgeQ.isPending) return <SectionSkeleton sectionKey="knowledge_bytes" />;
        if (!knowledgeQ.data?.cards.length) return null;
        return <KnowledgeSection cards={knowledgeQ.data.cards} onOpen={openWeb} />;
      case 'around_you':
        if (peersQ.isPending) return <SectionSkeleton sectionKey="around_you" />;
        if (!peersQ.data?.length) return null;
        return <PeersSection peers={peersQ.data} go={go} />;
      default:
        return null;
    }
  };

  return (
    <View style={styles.root}>
      {topBar}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.orange.solid}
            colors={[C.orange.solid]}
          />
        }
      >
        {/* ── Hero greeting ── */}
        <View style={styles.hero}>
          <GradientFill colors={[C.orange.ink, C.orange.solid, C.teal.solid]} dir={165} />
          <HexDecor size={150} top={-30} right={-26} opacity={0.09} />
          <HexDecor size={110} bottom={-26} left={-30} opacity={0.07} />
          <Text style={styles.heroDate}>{dateStr.toUpperCase()}</Text>
          <Text style={styles.heroGreeting}>
            {greeting}
            {student.first ? `, ${student.first}` : ''}.
          </Text>
          {/* Points/XP pill — DUMMY data, no gamification endpoint yet and web shows no points.
              HIDDEN (kept in place) behind SHOW_POINTS; flip the flag to re-enable. */}
          {SHOW_POINTS ? (
            <View style={styles.pointsRow}>
              <Touchable
                accessibilityLabel="Your points"
                onPress={() => showToast('Points & progress — coming soon')}
                style={styles.pointsPill}
              >
                <View style={styles.pointsZap}>
                  <Icon.zap size={14} color="#FFD27A" />
                </View>
                <Text style={styles.pointsValue}>{student.xp.toLocaleString()}</Text>
                <Text style={styles.pointsLabel}>points</Text>
                <Icon.chevronRight size={14} color="rgba(255,255,255,0.85)" />
              </Touchable>
            </View>
          ) : null}
        </View>

        {/* ── Quick actions ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRow}
        >
          {/* Hide coming-soon placeholders (Ask AI) — kept in QUICK, just not rendered while
              SHOW_COMING_SOON_ACTIONS is false. Drop the `m` marker (or flip the flag) to show. */}
          {QUICK.filter(
            (q) =>
              (SHOW_COMING_SOON_ACTIONS || !q.m) &&
              // Timetable rides with attendance (same backend gate) — hide its chip when off.
              (attendanceOn || q.k !== 'timetable'),
          ).map((q) => {
            const QI = q.icon;
            return (
              <Touchable
                key={q.k}
                accessibilityLabel={q.label}
                onPress={() => go(q.k, q.m)}
                style={styles.quickPill}
              >
                <View style={styles.quickIcon}>
                  <QI size={14} color={C.orange.solid} />
                </View>
                <Text style={styles.quickLabel}>{q.label}</Text>
              </Touchable>
            );
          })}
        </ScrollView>

        <View style={styles.sections}>
          {/* Course registration — sits between the quick actions and Quick stats, matching
              the legacy iOS dashboard's placement. PINNED: not part of the customizable
              layout, so it can't be reordered or removed. The card renders null (heading
              included) unless the runtime gate is on AND there's a registration window, so it
              costs nothing for colleges that don't use it. */}
          <CourseRegistrationSection window={statsQ.data?.courseRegistration ?? null} />
          {/* Quick stats — pinned, NOT customizable (backend: fixed, not in layout). */}
          {renderSection('stats')}
          {/* While the layout is still loading, the sections below are unknown — show a few
              placeholder skeletons (header + quick actions + stats above already render). */}
          {layoutPending ? (
            <>
              <SectionSkeleton sectionKey="today_timetable" />
              <SectionSkeleton sectionKey="faculty_feed" />
              <SectionSkeleton sectionKey="my_courses" />
              <SectionSkeleton sectionKey="insights_actions" />
            </>
          ) : null}
          {customize ? (
            <View style={styles.customizeBar}>
              <Icon.grid size={15} color={C.orange.solid} />
              <View style={{ flex: 1 }}>
                <Text style={styles.customizeTitle}>Arranging your home</Text>
                <Text style={styles.customizeSub}>
                  Reorder with the arrows, × to hide. Saved automatically.
                </Text>
              </View>
              <Touchable
                accessibilityLabel="Reset to default"
                onPress={resetHome}
                style={styles.customizeReset}
              >
                <Icon.refresh size={12} color={T.muted} />
                <Text style={styles.customizeResetText}>Reset</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Done"
                onPress={() => setCustomize(false)}
                style={styles.customizeDone}
              >
                <Text style={styles.customizeDoneText}>Done</Text>
              </Touchable>
            </View>
          ) : null}
          {effectiveOrder
            .filter((k) => k !== 'stats' && !HIDDEN_SECTIONS.has(k))
            .map((k, i, arr) => (
              <SectionSlot
                key={k}
                customize={customize}
                title={SECTION_TITLES[k] ?? k}
                first={i === 0}
                last={i === arr.length - 1}
                onUp={() => moveSection(k, -1)}
                onDown={() => moveSection(k, 1)}
                onHide={() => hideSection(k)}
              >
                {renderSection(k)}
              </SectionSlot>
            ))}
          {customize && hiddenSections.length ? (
            <View style={styles.addTray}>
              <Text style={styles.addTrayLabel}>ADD A SECTION</Text>
              <View style={styles.addTrayRow}>
                {hiddenSections.map((k) => (
                  <Touchable
                    key={k}
                    accessibilityLabel={`Add ${SECTION_TITLES[k] ?? k}`}
                    onPress={() => addSection(k)}
                    style={styles.addChip}
                  >
                    <Icon.plus size={12} color={C.orange.solid} />
                    <Text style={styles.addChipText}>{SECTION_TITLES[k] ?? k}</Text>
                  </Touchable>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <NavDrawer
        open={drawer}
        onClose={() => setDrawer(false)}
        go={go}
        student={student}
        onLogout={confirmLogout}
      />
    </View>
  );
};

// Wraps a section in Customize mode with reorder/hide controls; renders children plainly
// otherwise. While arranging, the section itself is non-interactive (pointerEvents off).
const SectionSlot = ({
  customize,
  title,
  first,
  last,
  onUp,
  onDown,
  onHide,
  children,
}: {
  customize: boolean;
  title: string;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onHide: () => void;
  children: ReactNode;
}): JSX.Element => {
  if (!customize) return <>{children}</>;
  return (
    <View style={styles.slot}>
      <View style={styles.slotBar}>
        <Text style={styles.slotTitle} numberOfLines={1}>
          {title}
        </Text>
        <Touchable
          accessibilityLabel="Move up"
          disabled={first}
          onPress={onUp}
          style={styles.slotBtn}
        >
          <Icon.arrowUp size={14} color={first ? T.line : T.muted} />
        </Touchable>
        <Touchable
          accessibilityLabel="Move down"
          disabled={last}
          onPress={onDown}
          style={styles.slotBtn}
        >
          <Icon.arrowDown size={14} color={last ? T.line : T.muted} />
        </Touchable>
        <Touchable accessibilityLabel="Hide" onPress={onHide} style={styles.slotBtn}>
          <Icon.x size={14} color={ST.danger} />
        </Touchable>
      </View>
      <View pointerEvents="none">{children}</View>
    </View>
  );
};

// ── KPI card ──
const KpiCard = ({ k }: { k: Kpi }): JSX.Element => {
  const KI = Icon[k.iconKey] as IconCmp;
  const tone = k.accent ? toneFor(k.accent) : null;
  return (
    <View style={styles.kpiCard}>
      <View style={styles.kpiHead}>
        <View style={[styles.kpiIcon, { backgroundColor: tone ? tone.soft : T.surfaceAlt }]}>
          <KI size={14} color={tone ? tone.solid : T.muted} />
        </View>
        <Text style={styles.kpiLabel}>{k.label}</Text>
      </View>
      {/* Single inline Text line (value + sub + trend) so the green trend never wraps to a
          2nd row — nested Texts baseline-align by font size automatically. */}
      <Text style={styles.kpiValueRow} numberOfLines={1}>
        <Text style={styles.kpiValue}>{k.value}</Text>
        {k.sub ? <Text style={styles.kpiSub}>{`  ${k.sub}`}</Text> : null}
        {k.trend ? (
          <Text style={[styles.kpiTrendText, { color: k.good ? ST.success : ST.danger }]}>
            {`  ${k.good ? '↑' : '↓'} ${k.trend}`}
          </Text>
        ) : null}
      </Text>
    </View>
  );
};

// ── Faculty (From your Faculty) card ──
const FAC_ICON: Record<string, IconCmp> = {
  Announcement: Icon.flag,
  'Live class': Icon.play,
  Quiz: Icon.target,
  'Objective Test': Icon.target,
  'Coding Test': Icon.code,
  'Subjective Test': Icon.docs,
  Assignment: Icon.docs,
  Material: Icon.book,
  'Curiosity Check': Icon.sparkles,
  'Doubt reply': Icon.chat,
};
const FacultyCard = ({
  a,
  onPress,
  added,
  onAdd,
}: {
  a: FacultyItem;
  onPress: () => void;
  added?: boolean;
  onAdd?: (a: FacultyItem, target: string) => void;
}): JSX.Element => {
  const [picking, setPicking] = useState(false);
  const TI = FAC_ICON[a.type] ?? Icon.docs;
  const tone = a.type === 'Live class' || a.type === 'Coding Test' ? C.teal : C.orange;
  const important = a.status === 'pinned';
  // IOS-021/IOS-027: faculty still forming groups → show a "Groups are forming" chip, hide Start/+.
  const groupsForming = !!a.groupsForming;
  // Plannable when it's an ongoing (status 'open') or upcoming activity with real ids.
  const canPlan =
    !!onAdd &&
    !groupsForming &&
    a.activityId != null &&
    a.featureId != null &&
    (a.status === 'open' || a.action === 'Upcoming');
  const live = a.status === 'live';
  const open = a.status === 'open' || (a.due ?? '').toLowerCase().includes('open now');
  const ring = live ? ST.success : open ? ST.warning : null;
  // Time pill
  let timeText: string | null = null;
  let timeFg: string = tone.ink;
  let timeBg: string = tone.soft;
  if (live) {
    timeText = a.start && a.end ? `Live now · ${a.start}–${a.end}` : 'Live now';
    timeFg = ST.success;
    timeBg = ST.successSoft;
  } else if (open) {
    timeText = a.due ?? 'Open now';
    timeFg = ST.warning;
    timeBg = ST.warningSoft;
  } else if (a.due) {
    timeText = a.due;
  }
  return (
    <View
      style={[
        styles.facCard,
        {
          borderLeftColor: important ? C.orange.solid : tone.solid,
          borderColor: important ? `${C.orange.solid}55` : live ? `${ST.success}66` : T.line,
          backgroundColor: important ? `${C.orange.solid}0A` : T.surface,
        },
      ]}
    >
      <View style={styles.facRow}>
        <Touchable accessibilityLabel={a.title} onPress={onPress} style={styles.facRowTap}>
          <View
            style={[
              styles.facIcon,
              {
                backgroundColor: tone.soft,
                borderColor: ring ?? 'transparent',
                borderWidth: ring ? 1.5 : 0,
              },
            ]}
          >
            <TI size={17} color={tone.solid} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.facTopRow}>
              <Text style={[styles.facType, { color: tone.ink }]}>{a.type.toUpperCase()}</Text>
              <Text style={styles.facCourse}>· {a.course}</Text>
            </View>
            <Text style={styles.facTitle}>{a.title}</Text>
          </View>
        </Touchable>
        {canPlan ? (
          added ? (
            <View style={[styles.facPlusBtn, styles.facAddedBtn]}>
              <Icon.check size={15} color={ST.success} />
            </View>
          ) : (
            <Touchable
              accessibilityLabel="Add to planner"
              onPress={() => setPicking((p) => !p)}
              style={styles.facPlusBtn}
            >
              <Icon.plus size={15} color={T.muted} />
            </Touchable>
          )
        ) : null}
        {groupsForming ? null : a.action === 'Submitted' ? (
          // A submitted activity is done — show a non-tappable status chip, NOT a solid button that
          // only toasts on tap. Mirrors the Activity Wall, where non-actionable states read as a
          // chip/pill rather than a fake CTA.
          <View style={styles.facChip}>
            <Icon.check size={11} color={ST.success} />
            <Text style={styles.facChipText}>{a.action}</Text>
          </View>
        ) : (
          <Touchable
            accessibilityLabel={a.action}
            onPress={onPress}
            style={[styles.facAction, { backgroundColor: live ? ST.success : C.orange.solid }]}
          >
            {live ? <Icon.play size={11} color="#fff" /> : null}
            <Text style={styles.facActionText}>{a.action}</Text>
          </Touchable>
        )}
      </View>
      {/* Full width, not nested in the icon/title column — the icon on the left and the plan/
          action buttons on the right narrow that column for its whole height, not just next to
          them, so this is the only way these get the card's full width in this same position. */}
      {timeText ? (
        <View style={[styles.facTime, { backgroundColor: timeBg }]}>
          <Icon.clock size={11} color={timeFg} />
          <Text style={[styles.facTimeText, { color: timeFg }]}>{timeText}</Text>
        </View>
      ) : null}
      {/* IOS-021/IOS-027: "Groups are forming" status shown on the card (mirrors the Activity Wall). */}
      {groupsForming ? (
        <View style={styles.facFormingChip}>
          <Text style={styles.facFormingText}>Groups are forming</Text>
        </View>
      ) : null}
      <View style={styles.facMetaRow}>
        {a.mins != null ? (
          <View style={styles.facMeta}>
            <Icon.refresh size={10} color={T.mutedSoft} />
            <Text style={styles.facMetaText}>{a.mins} min</Text>
          </View>
        ) : null}
        {/* CSM-S01: Case Studies (feature 34) have no questions — hide the count for them.
            A zero count is also hidden: activities without questions (e.g. Projects) came
            back as questions_count 0 and showed a meaningless "0 questions" (#75). */}
        {a.questions != null && a.questions > 0 && a.featureId !== 34 ? (
          <View style={styles.facMeta}>
            <Icon.docs size={10} color={T.mutedSoft} />
            <Text style={styles.facMetaText}>{a.questions} questions</Text>
          </View>
        ) : null}
        {/* Faculty name always leads left on its own line (see facFrom). */}
        <Text style={styles.facFrom}>{a.from}</Text>
      </View>
      {canPlan && picking && !added ? (
        <DeadlineChooser
          // A target deadline can't be later than the activity's own close time.
          maxEnd={a.endTime}
          onPick={(d) => {
            onAdd?.(a, d);
            setPicking(false);
          }}
          onCancel={() => setPicking(false)}
        />
      ) : null}
    </View>
  );
};

// ── Course card ──
const CourseCard = ({
  c,
  tone,
  onPress,
}: {
  c: Course;
  tone: Tone;
  onPress: () => void;
}): JSX.Element => {
  const initials = initialsOf(c.name); // null-safe (course name can be missing from live data)
  return (
    <Touchable accessibilityLabel={c.name} onPress={onPress} style={styles.courseCard}>
      <View style={styles.courseHeader}>
        <GradientFill colors={[tone.solid, tone.ink]} />
        <HexDecor size={64} top={-14} right={-8} opacity={0.12} />
        <View style={styles.courseInitials}>
          <Text style={styles.courseInitialsText}>{initials}</Text>
        </View>
        <Ring value={c.progress} size={38} stroke={4.5} color="#fff" track="rgba(255,255,255,0.3)">
          <Text style={styles.courseRingText}>{c.progress}%</Text>
        </Ring>
      </View>
      <View style={styles.courseBody}>
        {/* Subject code/ID intentionally not shown — the clean course name is enough; the code
            stays in data only (used as the list key). */}
        <Text style={styles.courseName} numberOfLines={2}>
          {c.name}
        </Text>
        {c.faculty ? (
          <View style={styles.courseNext}>
            <Icon.user size={11} color={tone.solid} />
            <Text style={styles.courseNextText} numberOfLines={1}>
              {c.faculty}
            </Text>
          </View>
        ) : null}
      </View>
    </Touchable>
  );
};

const card: ViewStyleCard = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 16,
};
type ViewStyleCard = {
  backgroundColor: string;
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  // top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingBottom: 9,
    backgroundColor: C.orange.ink,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderColor: 'rgba(255,255,255,0.92)',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: { fontFamily: FONTS.serif, fontSize: 18, color: '#fff' },
  appName: { fontSize: 16, fontFamily: FONTS.sansBold, color: '#fff', letterSpacing: -0.3 },
  // hero
  hero: { overflow: 'hidden', paddingTop: 16, paddingHorizontal: 18, paddingBottom: 22 },
  heroDate: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 0.3,
  },
  heroGreeting: {
    fontFamily: FONTS.serif,
    fontSize: 27,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: '#fff',
    marginTop: 2,
  },
  pointsRow: { flexDirection: 'row', marginTop: 14 },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingLeft: 9,
    paddingRight: 12,
  },
  pointsZap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsValue: { fontSize: 14, fontFamily: FONTS.monoBold, color: '#fff', letterSpacing: -0.3 },
  pointsLabel: { fontSize: 10.5, color: 'rgba(255,255,255,0.85)' },
  // quick actions
  quickRow: {
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 8,
    paddingLeft: 9,
    paddingRight: 13,
  },
  quickIcon: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: C.orange.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  // sections
  sections: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 18 },
  // ── Customize mode ──
  customizeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.orange.solid,
    backgroundColor: C.orange.soft,
  },
  customizeTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: C.orange.ink },
  customizeSub: { fontFamily: FONTS.sans, fontSize: 11, color: T.muted, marginTop: 1 },
  customizeDone: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.orange.solid,
  },
  customizeDoneText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: '#fff' },
  customizeReset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  customizeResetText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.ink },
  slot: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderStyle: 'dashed',
    padding: 8,
    gap: 8,
    backgroundColor: T.chip,
  },
  slotBar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotTitle: {
    flex: 1,
    fontFamily: FONTS.sansSemibold,
    fontSize: 12,
    color: T.ink,
    letterSpacing: 0.2,
  },
  slotBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: '#fff',
  },
  addTray: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderStyle: 'dashed',
    padding: 12,
    gap: 10,
  },
  addTrayLabel: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: T.muted,
  },
  addTrayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: C.orange.solid,
    backgroundColor: C.orange.soft,
  },
  addChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: C.orange.ink },
  card: { ...card, paddingVertical: 15, paddingHorizontal: 16 },
  // Empty state for "Up next" when there are no confirmed classes today (matches web).
  emptyCard: {
    ...card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  emptyText: { fontSize: 12.5, color: T.mutedSoft },
  // kpi
  kpiRow: { flexDirection: 'row', gap: 9, paddingHorizontal: 0, paddingBottom: 4 },
  // flexShrink:0 (matches the prototype) — the card grows to fit value+sub+trend on one line
  // instead of being pinned to minWidth (which wrapped the green trend to a 2nd line).
  kpiCard: { ...card, flexShrink: 0, minWidth: 126, paddingVertical: 12, paddingHorizontal: 13 },
  kpiHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kpiIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  kpiValueRow: { marginTop: 9 },
  kpiValue: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink, letterSpacing: -0.4 },
  kpiSub: { fontSize: 10.5, color: T.mutedSoft },
  kpiTrendText: { fontSize: 11, fontFamily: FONTS.monoBold },
  // up next
  upnextRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  upnextTime: { alignItems: 'center' },
  upnextStart: { fontSize: 19, fontFamily: FONTS.monoBold, color: T.ink, lineHeight: 20 },
  upnextEnd: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  upnextDivider: { width: 1, alignSelf: 'stretch', backgroundColor: T.lineSoft },
  // minWidth:0 lets this flex column actually shrink (RN flex children default to min-width:auto,
  // which was pushing the course/room past the countdown pill → overlap). Pairs with countdown's
  // flexShrink:0 so the pill always keeps its full width and the middle yields instead.
  upnextMid: { flex: 1, minWidth: 0 },
  upnextCourse: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  upnextMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  modeChip: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, minWidth: 0 },
  roomText: { fontSize: 11.5, color: T.muted, flexShrink: 1 },
  countdown: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    overflow: 'hidden',
    flexShrink: 0,
  },
  // faculty
  facCard: {
    ...card,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderLeftWidth: 3,
  },
  facRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  facRowTap: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  facPlusBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facAddedBtn: { backgroundColor: ST.successSoft, borderColor: 'transparent' },
  facIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  facType: { fontSize: 8.5, fontFamily: FONTS.monoBold, letterSpacing: 0.3 },
  facCourse: { fontSize: 10, color: T.mutedSoft },
  facTitle: {
    fontSize: 13,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 17,
    marginTop: 3,
  },
  facTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    // Fills the column's full available width (not shrink-to-content) — the Started/Ends range
    // text is long enough to wrap mid-phrase in a compact pill; this uses all the room the
    // column actually has instead of sizing to content.
    alignSelf: 'stretch',
    marginTop: 7,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 7,
  },
  facTimeText: { flex: 1, fontSize: 10.5, fontFamily: FONTS.monoBold },
  // IOS-021/IOS-027: "Groups are forming" chip on the faculty card
  facFormingChip: {
    alignSelf: 'flex-start',
    marginTop: 7,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: T.surfaceAlt,
  },
  facFormingText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },
  facMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
    flexWrap: 'wrap',
  },
  facMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 6,
  },
  facMetaText: { fontSize: 10, fontFamily: FONTS.monoMedium, color: T.muted },
  // Faculty name always leads left on its OWN line (width:100% forces it to wrap below the meta
  // chips) — consistent across cards with chips (Objective) and without (Case Studies). Was
  // marginLeft:'auto', which right-aligned it whenever meta chips were present.
  facFrom: { fontSize: 10, color: T.mutedSoft, width: '100%', marginTop: 1 },
  facAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignSelf: 'flex-start',
  },
  facActionText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: '#fff' },
  // Non-tappable "inform" chip (e.g. Submitted) — muted, no button affordance.
  facChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignSelf: 'flex-start',
    backgroundColor: T.surfaceAlt,
  },
  facChipText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  facMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 10,
    paddingVertical: 9,
  },
  facMoreText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  // courses
  courseRow: { flexDirection: 'row', gap: 11, paddingBottom: 4 },
  courseCard: {
    width: 172,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 15,
    overflow: 'hidden',
  },
  courseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 13,
    overflow: 'hidden',
  },
  courseInitials: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseInitialsText: { fontFamily: FONTS.monoBold, fontSize: 12, color: '#fff' },
  courseRingText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: '#fff' },
  courseBody: { paddingTop: 11, paddingHorizontal: 13, paddingBottom: 13 },
  courseCode: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.4,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
  courseName: {
    fontSize: 13.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    lineHeight: 16,
    marginTop: 1,
    // Reserve 2 lines so cards keep equal height (no code line above the name), whether the name
    // wraps to 1 or 2 lines.
    minHeight: 32,
  },
  courseNext: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  courseNextText: { fontSize: 10.5, color: T.muted },
});
