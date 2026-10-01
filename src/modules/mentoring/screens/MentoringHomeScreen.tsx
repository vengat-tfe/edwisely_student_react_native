// Mentoring hub — 1:1 with the prototype's MentoringHub() (+ its App() sheet wiring).
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@core/api';
import { EmptyState, ErrorState, Loader, Screen, Touchable } from '@core/components';
import { hideLoader, showLoader, showToast } from '@core/utils';

import { addToDeviceCalendar } from '../calendarExport';
import { fallbackCounsellor } from '../counsellingConstants';
import {
  useAcceptReschedule,
  useAcceptWaitlistOffer,
  useCancelCounsellingSession,
  useCounsellingInvite,
  useCounsellingMe,
  useCounsellingSessions,
  useCounsellingWaitlist,
  useCounsellors,
  useDeclineWaitlistOffer,
  useDismissCounsellingInvite,
  useJoinWaitlist,
  useLeaveWaitlist,
  useRequestCounsellingSession,
  useRescheduleCounsellingSession,
  useSubmitPhq9,
} from '../hooks/useCounselling';
import type { PickedFile } from '../pickers';
import {
  CancelSessionSheet,
  Card,
  Chip,
  CounselRescheduleSheet,
  Header,
  Icon,
  inputStyle,
  JoinWaitlistSheet,
  MentorCard,
  MentorHistorySheet,
  MeetingCard,
  Phq9Sheet,
  RequestCounsellingSheet,
  RetryNotice,
  RequestSheet,
  RescheduleSheet,
  SessionDetailSheet,
  SubHead,
  TaskRow,
  TaskSheet,
  Tabs,
} from '../components';
import {
  useAckNudge,
  useAddMeetingToCalendar,
  useAddTaskUpdate,
  useGrowth,
  useMarkTaskDone,
  useMentor,
  useMentorChangedRealtime,
  useMentorHistory,
  useMentorSlots,
  useMentoringFeed,
  useMentoringMeetings,
  useMentoringTasks,
  useRemoveMeetingFromCalendar,
  useRequestMeeting,
  useRescheduleMeeting,
  useSubmitTask,
  useTaskDetail,
  useTerms,
  useUnreadMessageCount,
} from '../hooks/useMentoring';
import { hasMeetingEnded, serverMessage } from '../services/mentoringApi';
import { C, FONTS, ST, T, feedLabel, feedMeta } from '../theme';
import { CounsellingTab, type RequestSheetTarget } from './CounsellingTab';
import type {
  Counsellor,
  CounsellingSession,
  FeedItem,
  FeedKind,
  GrowthSummary,
  JoinWaitlistInput,
  Meeting,
  MentorHistoryEntry,
  MentorProfile,
  MentoringStackParamList,
  MentoringTask,
  RequestCounsellingInput,
  RequestMeetingInput,
  RescheduleCounsellingInput,
  SlotSelection,
  SubmitPhq9Input,
  Term,
  WaitlistEntry,
} from '../types';

type Nav = NativeStackNavigationProp<MentoringStackParamList>;
type TabKey = 'overview' | 'tasks' | 'meetings' | 'growth' | 'counselling';
type MeetingModeFilter = 'all' | '1:1' | 'group';

const HIST_TYPES: { id: MeetingModeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '1:1', label: '1:1' },
  { id: 'group', label: 'Group' },
];

export const MentoringHomeScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();

  // Refreshes mentor + everything scoped to it (tasks/meetings/thread/feed) the
  // instant the backend reassigns/unassigns this student's mentor — no manual
  // refresh needed.
  useMentorChangedRealtime();

  const mentorQ = useMentor();
  const historyQ = useMentorHistory();
  const slotsQ = useMentorSlots();
  const tasksQ = useMentoringTasks();
  const meetingsQ = useMentoringMeetings();
  const feedQ = useMentoringFeed();
  const growthQ = useGrowth();
  // Real per-student semesters — not blocking (many students have none tagged yet).
  const termsQ = useTerms();
  // Real unread-from-mentor count for the header's Messages badge — not
  // blocking, and NOT the same thing as `unreadFeed` (unread nudges) below.
  const unreadMessagesQ = useUnreadMessageCount();

  // Counselling / Wellbeing Cell — own query set, fetched here (not lazily
  // inside CounsellingTab) so its 6 sheets can be rendered as SIBLINGS of the
  // hub's <ScrollView> (screen-fixed), matching how every other tab's sheets
  // already work. A sheet rendered from *inside* a tab component mounted in
  // the ScrollView measures its absolute-fill overlay against that tab's own
  // (very tall, scrolling) content column instead of the viewport — it looks
  // like a plain dim with the actual panel stuck off past the bottom.
  const counsellingMeQ = useCounsellingMe();
  const counsellorsQ = useCounsellors();
  const counsellingSessionsQ = useCounsellingSessions();
  const counsellingWaitlistQ = useCounsellingWaitlist();
  const counsellingInviteQ = useCounsellingInvite();

  const markDone = useMarkTaskDone();
  const addUpdate = useAddTaskUpdate();
  const submitTask = useSubmitTask();
  const requestMeeting = useRequestMeeting();
  const rescheduleMeeting = useRescheduleMeeting();
  const ackNudge = useAckNudge();
  const addToCalendar = useAddMeetingToCalendar();
  const removeFromCalendar = useRemoveMeetingFromCalendar();

  const requestCounsellingSession = useRequestCounsellingSession();
  const rescheduleCounsellingSession = useRescheduleCounsellingSession();
  const acceptCounsellingReschedule = useAcceptReschedule();
  const cancelCounsellingSession = useCancelCounsellingSession();
  const submitCounsellingPhq9 = useSubmitPhq9();
  const joinCounsellingWaitlist = useJoinWaitlist();
  const leaveCounsellingWaitlist = useLeaveWaitlist();
  const acceptCounsellingWaitlistOffer = useAcceptWaitlistOffer();
  const declineCounsellingWaitlistOffer = useDeclineWaitlistOffer();
  const dismissCounsellingInviteMutation = useDismissCounsellingInvite();

  const [tab, setTab] = useState<TabKey>('overview');
  const [histOpen, setHistOpen] = useState(false);
  const [term, setTerm] = useState('all');
  const [mtype, setMtype] = useState<MeetingModeFilter>('all');
  const [taskTerm, setTaskTerm] = useState('all');
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [rescheduleMt, setRescheduleMt] = useState<Meeting | null>(null);

  const [counselRequestOpen, setCounselRequestOpen] = useState<RequestSheetTarget | null>(null);
  const [counselDetailSess, setCounselDetailSess] = useState<CounsellingSession | null>(null);
  const [counselCancelSess, setCounselCancelSess] = useState<CounsellingSession | null>(null);
  const [counselMoveSess, setCounselMoveSess] = useState<CounsellingSession | null>(null);
  const [counselPhqSess, setCounselPhqSess] = useState<CounsellingSession | null>(null);
  const [counselWaitForId, setCounselWaitForId] = useState<string | null>(null);

  // The list only carries a thread COUNT, not real content — the sheet needs
  // the real detail (correct thread attribution, note, resources, attachments).
  const taskDetailQ = useTaskDetail(openTaskId);

  // `!== undefined` (not truthy) because growth legitimately resolves to `null`
  // once loaded (no insight generated yet) — that's a loaded state, not pending.
  // Only the mentor is blocking (every section needs it). The rest just need to
  // have SETTLED — loaded or failed — so the first paint doesn't jump; a failed
  // one shows an inline RetryNotice in its own section instead of taking the
  // whole screen down (web parity). Slots aren't waited on at all: they're only
  // used inside the request / reschedule sheets.
  const settled = (q: { data: unknown; isError: boolean }): boolean =>
    q.data !== undefined || q.isError;
  const ready =
    mentorQ.data !== undefined &&
    settled(historyQ) &&
    settled(tasksQ) &&
    settled(meetingsQ) &&
    settled(feedQ) &&
    settled(growthQ);

  // Not having a mentor assigned yet is a normal state for some students, not a
  // crash — give it its own friendly screen instead of the generic error state.
  const mentorNotFound =
    mentorQ.isError && mentorQ.error instanceof ApiError && mentorQ.error.kind === 'notFound';

  if (mentorNotFound) {
    return (
      <Screen scroll={false} padded={false}>
        <EmptyState
          title="No mentor assigned yet"
          body="You don't have a mentor assigned right now. Check back soon, or reach out to your department if this looks wrong."
          actionLabel="Retry"
          onAction={() => mentorQ.refetch()}
        />
      </Screen>
    );
  }

  if (mentorQ.isError) {
    return (
      <Screen scroll={false} padded={false}>
        <ErrorState error={mentorQ.error} onRetry={() => mentorQ.refetch()} />
      </Screen>
    );
  }

  if (!ready) {
    return (
      <Screen scroll={false} padded={false}>
        <Loader />
      </Screen>
    );
  }

  const mentor = mentorQ.data!;
  const history = historyQ.data ?? [];
  const slots = slotsQ.data ?? [];
  // Placement tasks belong to the Placements module, not mentoring — hidden from
  // the lists and the counts (web parity).
  const tasks = (tasksQ.data ?? []).filter((t: MentoringTask) => t.type !== 'Placement');
  const meetings = meetingsQ.data ?? [];
  const feed = feedQ.data ?? [];
  const growth = growthQ.data ?? null;
  const allTermsChip: Term = { id: 'all', label: 'All terms' };

  const open = tasks.filter((t: MentoringTask) => t.status !== 'done');
  const doneTasks = tasks.filter((t: MentoringTask) => t.status === 'done');
  const doneFiltered = doneTasks.filter(
    (t: MentoringTask) => taskTerm === 'all' || t.term === taskTerm,
  );
  // Term chips only for terms that actually have items — an empty term chip is
  // just a dead end (web TasksTab/MeetingsTab parity). The row itself is hidden
  // when there's at most one such term (see the tabs).
  const termsWith = (has: (id: string) => boolean): Term[] => [
    allTermsChip,
    ...(termsQ.data ?? []).filter((tm) => has(tm.id)),
  ];
  const taskTerms = termsWith((id) => doneTasks.some((t: MentoringTask) => t.term === id));
  const inTerm = (m: Meeting): boolean => term === 'all' || m.term === term;
  // 'ongoing' (mentor started the meeting) counts as upcoming, not history — it's
  // still in progress, not done/cancelled. hasMeetingEnded moves a meeting whose
  // real time has passed (but whose status the mentor never closed out) into
  // history, instead of it occupying "Upcoming"/"Up next" indefinitely.
  const upcoming = meetings.filter(
    (m: Meeting) =>
      (m.status === 'scheduled' || m.status === 'requested' || m.status === 'ongoing') &&
      !hasMeetingEnded(m),
  );
  const pastAll = meetings.filter(
    (m: Meeting) =>
      (m.status === 'done' || m.status === 'cancelled' || hasMeetingEnded(m)) && inTerm(m),
  );
  const historyMeetings = pastAll.filter((m: Meeting) => mtype === 'all' || m.mode === mtype);
  const meetingTerms = termsWith((id) =>
    meetings.some(
      (m: Meeting) =>
        m.term === id && (m.status === 'done' || m.status === 'cancelled' || hasMeetingEnded(m)),
    ),
  );
  // An ongoing meeting is the most urgent "up next" card, so it wins over a merely
  // scheduled one.
  const nextMeeting =
    meetings.find((m: Meeting) => m.status === 'ongoing' && !hasMeetingEnded(m)) ??
    meetings.find((m: Meeting) => m.status === 'scheduled' && !hasMeetingEnded(m));
  const unreadFeed = feed.filter((f: FeedItem) => f.kind === 'nudge' && !f.ack).length;

  // `me` (default counsellor) and the counsellor list shape the whole tab, so
  // they block it; sessions / waitlist only fill their own sections, so a
  // failure there is an inline RetryNotice instead of erroring the entire tab.
  const counsellingReady =
    counsellingMeQ.data !== undefined &&
    counsellorsQ.data !== undefined &&
    settled(counsellingSessionsQ) &&
    settled(counsellingWaitlistQ);
  const counsellingErroredQuery = [counsellingMeQ, counsellorsQ].find((q) => q.isError);
  const counsellingSectionFailed = counsellingSessionsQ.isError || counsellingWaitlistQ.isError;
  const counsellors = counsellorsQ.data ?? [];
  const counsellingSessions = counsellingSessionsQ.data ?? [];
  const counsellingWaitlist = counsellingWaitlistQ.data ?? [];
  const counsellingInvite = counsellingInviteQ.data ?? null;
  const counsellingDefaultId = counsellingMeQ.data?.defaultCounsellorId ?? null;
  const counsellorFor = (id: string): Counsellor =>
    counsellors.find((c) => c.id === id) ?? fallbackCounsellor(id);
  const counsellingActiveCount = counsellingSessions.filter(
    (s) => s.status === 'requested' || s.status === 'confirmed' || s.status === 'reschedule',
  ).length;
  // History is newest-first, so [0] is the latest assignment — but only a real
  // REassignment (it has a `from`) earns the banner; a student who's only ever
  // had the one mentor has nothing to announce.
  const lastChange = history[0]?.from ? history[0] : undefined;
  // Real detail once it's loaded; until then, an instant preview from the list
  // item (correct title/status/due) with an EMPTY thread — never the list's
  // fake placeholder thread (wrong "who", blank text) while detail is in flight.
  // Gated on `openTaskId` first so a stale cached detail from a previously
  // closed sheet can't keep `openTask` truthy (and the sheet stuck open).
  const openTask = !openTaskId
    ? null
    : (taskDetailQ.data ??
      (() => {
        const listItem = tasks.find((t: MentoringTask) => t.id === openTaskId);
        return listItem ? { ...listItem, thread: [] } : null;
      })());

  const handleMarkDone = (id: string): void => {
    markDone.mutate(id, {
      onSuccess: () => {
        setOpenTaskId(null);
        showToast('Submitted for review · your mentor notified');
      },
    });
  };
  const handleAddUpdate = (id: string, text: string): void => {
    addUpdate.mutate({ id, text }, { onSuccess: () => showToast('Update posted') });
  };
  const handleSubmitTask = (id: string, file: PickedFile): void => {
    submitTask.mutate(
      { id, file },
      {
        onSuccess: () => {
          setOpenTaskId(null);
          showToast('Submitted for review');
        },
      },
    );
  };
  // Slots aren't blocking on first paint — if that fetch failed, retry it as the
  // request sheet opens so the picker gets real availability.
  const openMeetingRequest = (): void => {
    if (slotsQ.isError) void slotsQ.refetch();
    setRequestOpen(true);
  };
  const handleRequestMeeting = (input: RequestMeetingInput): void => {
    requestMeeting.mutate(input, {
      onSuccess: () => {
        setRequestOpen(false);
        showToast('Meeting request sent');
      },
      onError: (error) => {
        // A 404 here specifically means the mentor backing this screen's stale
        // cache was unassigned/reassigned server-side since the mentor query last
        // ran — NOT "someone took the slot" (that's a 409, handled below).
        // Refetch mentor so the screen falls into its own "No mentor assigned
        // yet" / new-mentor state instead of just retrying against nothing.
        if (error instanceof ApiError && error.kind === 'notFound') {
          void mentorQ.refetch();
          showToast('Your mentor has changed — refreshing your mentor info');
          return;
        }
        // 409 is EITHER "someone just took that slot" OR "you already have a
        // pending request with this mentor" — show the backend's own reason so
        // the student isn't sent round picking new slots for the second case.
        // Refresh slots either way so a taken one drops out of the picker.
        void slotsQ.refetch();
        showToast(serverMessage(error, 'That slot just got taken — pick another time'));
      },
    });
  };
  const handleReschedule = (meeting: Meeting, sel: SlotSelection, note: string): void => {
    rescheduleMeeting.mutate(
      { id: meeting.id, sel, note: note || undefined },
      {
        onSuccess: () => {
          setRescheduleMt(null);
          showToast('New time requested');
        },
        onError: () => void slotsQ.refetch(),
      },
    );
  };
  const handleAck = (id: string): void => {
    ackNudge.mutate(id, { onSuccess: () => showToast('Acknowledged') });
  };
  const handleJoin = (m: Meeting): void => {
    if (!m.joinLink) {
      showToast('No online link for this meeting');
      return;
    }
    Linking.openURL(m.joinLink).catch(() => showToast('Could not open the meeting link'));
  };
  const handleCalendar = (m: Meeting): void => {
    if (m.addedToCalendar) {
      removeFromCalendar.mutate(m.id, {
        onSuccess: () => showToast('Removed from calendar'),
        onError: () => showToast('Could not remove from calendar'),
      });
      return;
    }
    if (!m.startsAt) {
      showToast('No exact time set yet — ask your mentor to confirm a time first');
      return;
    }
    addToCalendar.mutate(m.id, {
      onSuccess: () => {
        showToast('Added to calendar');
        // Best-effort native export (share sheet) — the in-app flag above is
        // what actually drives the Timetable view, so a failure here is silent.
        addToDeviceCalendar({
          title: m.title,
          start: new Date(m.startsAt!),
          durationMinutes: m.durationMinutes ?? 30,
          location: m.where,
          description: m.agenda,
        }).catch(() => undefined);
      },
      onError: () => showToast('Could not add to calendar'),
    });
  };

  // Which of THIS tab's own queries failed → one inline notice above it.
  const failedFor: Record<
    TabKey,
    { q: { isError: boolean; refetch: () => unknown }; l: string }[]
  > = {
    overview: [
      { q: tasksQ, l: 'to-dos' },
      { q: meetingsQ, l: 'meetings' },
      { q: feedQ, l: 'activity' },
      { q: growthQ, l: 'growth summary' },
      { q: historyQ, l: 'mentor history' },
    ],
    tasks: [{ q: tasksQ, l: 'to-dos' }],
    meetings: [{ q: meetingsQ, l: 'meetings' }],
    growth: [{ q: growthQ, l: 'growth summary' }],
    counselling: [],
  };
  const failedNow = failedFor[tab].filter((f) => f.q.isError);
  const sectionNotice =
    failedNow.length > 0 ? (
      <RetryNotice
        label={`Couldn't load your ${failedNow.map((f) => f.l).join(', ')}.`}
        onRetry={() => failedNow.forEach((f) => void f.q.refetch())}
      />
    ) : null;

  const openCounselRequest = (target?: RequestSheetTarget): void =>
    setCounselRequestOpen(target ?? {});
  const handleCounselRequestSubmit = (input: RequestCounsellingInput): void => {
    showLoader('Sending request…');
    requestCounsellingSession.mutate(input, {
      onSuccess: () => {
        setCounselRequestOpen(null);
        // Keyed off the FINAL urgency — a manually chosen Priority counts too,
        // not just one auto-raised by PHQ-9 item 9 (web parity).
        showToast(
          input.urgency === 'priority'
            ? 'Sent as priority · your counsellor notified'
            : 'Request sent · awaiting confirmation',
        );
      },
      onError: (error) =>
        showToast(
          error instanceof ApiError && error.status === 409
            ? 'That slot just got taken — pick another time'
            : serverMessage(error, 'Failed to send request'),
        ),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselCancel = (session: CounsellingSession, reason: string): void => {
    showLoader('Cancelling…');
    cancelCounsellingSession.mutate(
      { id: session.id, reason },
      {
        onSuccess: () => {
          setCounselCancelSess(null);
          showToast('Session cancelled · slot released');
        },
        onSettled: () => hideLoader(),
      },
    );
  };
  const handleCounselReschedule = (input: RescheduleCounsellingInput): void => {
    showLoader('Requesting new time…');
    rescheduleCounsellingSession.mutate(input, {
      onSuccess: () => {
        setCounselMoveSess(null);
        showToast('New time requested');
      },
      onError: (error) =>
        showToast(
          error instanceof ApiError && error.status === 409
            ? 'That slot just got taken — pick another time'
            : serverMessage(error, 'Failed to request new time'),
        ),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselAcceptTime = (session: CounsellingSession): void => {
    showLoader('Confirming…');
    acceptCounsellingReschedule.mutate(session.id, {
      onSuccess: () => showToast('Confirmed — see you then'),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselPhq = (input: SubmitPhq9Input): void => {
    showLoader('Saving your check-in…');
    submitCounsellingPhq9.mutate(input, {
      onSuccess: (res) => {
        setCounselPhqSess(null);
        showToast(res.flagged ? 'Check-in saved · counsellor notified' : 'Check-in saved');
      },
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselJoinWaitlist = (input: JoinWaitlistInput): void => {
    showLoader('Joining the waitlist…');
    joinCounsellingWaitlist.mutate(input, {
      onSuccess: () => {
        setCounselWaitForId(null);
        showToast("You're on the list · we'll tell you when a slot frees");
      },
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselLeaveWaitlist = (w: WaitlistEntry): void => {
    showLoader('Leaving the waitlist…');
    leaveCounsellingWaitlist.mutate(w.id, {
      onSuccess: () => showToast('Removed from the waitlist'),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselAcceptOffer = (w: WaitlistEntry): void => {
    showLoader('Booking…');
    acceptCounsellingWaitlistOffer.mutate(w.id, {
      onSuccess: () => showToast('Booked — the slot is yours'),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselDeclineOffer = (w: WaitlistEntry): void => {
    showLoader('Declining…');
    declineCounsellingWaitlistOffer.mutate(w.id, {
      onSuccess: () => showToast('No problem — you keep your place'),
      onSettled: () => hideLoader(),
    });
  };
  const handleCounselDismissInvite = (): void => {
    if (!counsellingInvite) return;
    showLoader('Please wait…');
    dismissCounsellingInviteMutation.mutate(counsellingInvite.id, {
      onSuccess: () => showToast('Nothing has been shared with your mentor'),
      onSettled: () => hideLoader(),
    });
  };

  return (
    <View style={styles.root}>
      <Header
        title="Mentoring"
        subtitle="Guidance & support"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
        right={
          <Touchable
            accessibilityLabel="Messages"
            onPress={() => navigation.navigate('Messages')}
            style={styles.msgBtn}
          >
            <Icon.chat size={17} color="#fff" />
            {(unreadMessagesQ.data ?? 0) > 0 ? <View style={styles.msgDot} /> : null}
          </Touchable>
        }
      />
      <Tabs
        active={tab}
        onChange={(k) => setTab(k as TabKey)}
        tabs={[
          { k: 'overview', label: 'Overview', icon: Icon.star },
          { k: 'tasks', label: 'To-dos', icon: Icon.flag, count: open.length },
          { k: 'meetings', label: 'Meetings', icon: Icon.calendar, count: upcoming.length },
          { k: 'growth', label: 'Growth', icon: Icon.trend },
          {
            k: 'counselling',
            label: 'Counselling',
            icon: Icon.heart,
            count: counsellingActiveCount || undefined,
          },
        ]}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {sectionNotice ? <View style={{ marginBottom: 14 }}>{sectionNotice}</View> : null}
        {tab === 'overview' ? (
          <OverviewTab
            mentor={mentor}
            open={open}
            nextMeeting={nextMeeting}
            growth={growth}
            feed={feed}
            unreadFeed={unreadFeed}
            lastChange={lastChange}
            onMessage={() => navigation.navigate('Messages')}
            onRequest={openMeetingRequest}
            onOpenTask={setOpenTaskId}
            onSeeAllTasks={() => setTab('tasks')}
            onSeeAllMeetings={() => setTab('meetings')}
            onJoin={handleJoin}
            onCalendar={handleCalendar}
            onReschedule={setRescheduleMt}
            onOpenHistory={() => setHistOpen(true)}
            onAck={handleAck}
          />
        ) : null}
        {tab === 'tasks' ? (
          <TasksTab
            open={open}
            doneTasks={doneTasks}
            doneFiltered={doneFiltered}
            terms={taskTerms}
            taskTerm={taskTerm}
            setTaskTerm={setTaskTerm}
            onOpenTask={setOpenTaskId}
          />
        ) : null}
        {tab === 'meetings' ? (
          <MeetingsTab
            upcoming={upcoming}
            pastAll={pastAll}
            history={historyMeetings}
            terms={meetingTerms}
            term={term}
            setTerm={setTerm}
            mtype={mtype}
            setMtype={setMtype}
            onRequest={openMeetingRequest}
            onJoin={handleJoin}
            onCalendar={handleCalendar}
            onReschedule={setRescheduleMt}
          />
        ) : null}
        {tab === 'growth' ? <GrowthTab growth={growth} /> : null}
        {tab === 'counselling' ? (
          counsellingErroredQuery ? (
            <ErrorState
              error={counsellingErroredQuery.error}
              onRetry={() => {
                counsellingMeQ.refetch();
                counsellorsQ.refetch();
              }}
            />
          ) : !counsellingReady ? (
            <View style={styles.counsellingLoading}>
              <Loader label="Loading the Wellbeing Cell…" color={C.plum.solid} />
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              {counsellingSectionFailed ? (
                <RetryNotice
                  label="Couldn't load all of your sessions and waitlist."
                  onRetry={() => {
                    if (counsellingSessionsQ.isError) void counsellingSessionsQ.refetch();
                    if (counsellingWaitlistQ.isError) void counsellingWaitlistQ.refetch();
                  }}
                />
              ) : null}
              <CounsellingTab
                counsellors={counsellors}
                sessions={counsellingSessions}
                waitlist={counsellingWaitlist}
                invite={counsellingInvite}
                defaultCounsellorId={counsellingDefaultId}
                onOpenRequest={openCounselRequest}
                onOpenDetail={setCounselDetailSess}
                onOpenCancel={setCounselCancelSess}
                onOpenMove={setCounselMoveSess}
                onOpenPhq={setCounselPhqSess}
                onOpenWaitlistJoin={setCounselWaitForId}
                onAcceptTime={handleCounselAcceptTime}
                onAcceptOffer={handleCounselAcceptOffer}
                onDeclineOffer={handleCounselDeclineOffer}
                onLeaveWaitlist={handleCounselLeaveWaitlist}
                onDismissInvite={handleCounselDismissInvite}
              />
            </View>
          )
        ) : null}
      </ScrollView>

      {openTask ? (
        <TaskSheet
          task={openTask}
          mentor={mentor}
          insets={insets}
          onClose={() => setOpenTaskId(null)}
          onMarkDone={handleMarkDone}
          onAddUpdate={handleAddUpdate}
          onSubmit={handleSubmitTask}
        />
      ) : null}
      {requestOpen ? (
        <RequestSheet
          mentorLast={mentor.last}
          slots={slots}
          insets={insets}
          onClose={() => setRequestOpen(false)}
          onSubmit={handleRequestMeeting}
        />
      ) : null}
      {rescheduleMt ? (
        <RescheduleSheet
          meeting={rescheduleMt}
          mentorLast={mentor.last}
          slots={slots}
          insets={insets}
          onClose={() => setRescheduleMt(null)}
          onSubmit={handleReschedule}
        />
      ) : null}
      {histOpen ? (
        <MentorHistorySheet history={history} insets={insets} onClose={() => setHistOpen(false)} />
      ) : null}

      {counselRequestOpen ? (
        <RequestCounsellingSheet
          counsellors={counsellors}
          defaultCounsellorId={counsellingDefaultId}
          initialCounsellorId={counselRequestOpen.counsellorId}
          initialDate={counselRequestOpen.date}
          initialTime24={counselRequestOpen.time24}
          insets={insets}
          onClose={() => setCounselRequestOpen(null)}
          onSubmit={handleCounselRequestSubmit}
        />
      ) : null}
      {counselDetailSess ? (
        <SessionDetailSheet
          session={counselDetailSess}
          counsellor={counsellorFor(counselDetailSess.counsellorId)}
          insets={insets}
          onClose={() => setCounselDetailSess(null)}
          onReschedule={setCounselMoveSess}
          onCancel={setCounselCancelSess}
          onPhq={setCounselPhqSess}
        />
      ) : null}
      {counselCancelSess ? (
        <CancelSessionSheet
          session={counselCancelSess}
          counsellor={counsellorFor(counselCancelSess.counsellorId)}
          insets={insets}
          onClose={() => setCounselCancelSess(null)}
          onSubmit={handleCounselCancel}
        />
      ) : null}
      {counselMoveSess ? (
        <CounselRescheduleSheet
          session={counselMoveSess}
          counsellor={counsellorFor(counselMoveSess.counsellorId)}
          insets={insets}
          onClose={() => setCounselMoveSess(null)}
          onSubmit={handleCounselReschedule}
        />
      ) : null}
      {counselPhqSess ? (
        <Phq9Sheet
          session={counselPhqSess}
          counsellorName={counsellorFor(counselPhqSess.counsellorId).name}
          insets={insets}
          onClose={() => setCounselPhqSess(null)}
          onSubmit={handleCounselPhq}
        />
      ) : null}
      {counselWaitForId ? (
        <JoinWaitlistSheet
          counsellor={counsellorFor(counselWaitForId)}
          insets={insets}
          onClose={() => setCounselWaitForId(null)}
          onSubmit={handleCounselJoinWaitlist}
        />
      ) : null}
    </View>
  );
};

// ── Overview tab ────────────────────────────────────────────────────
const OverviewTab = ({
  mentor,
  open,
  nextMeeting,
  growth,
  feed,
  unreadFeed,
  lastChange,
  onMessage,
  onRequest,
  onOpenTask,
  onSeeAllTasks,
  onSeeAllMeetings,
  onJoin,
  onCalendar,
  onReschedule,
  onOpenHistory,
  onAck,
}: {
  mentor: MentorProfile;
  open: MentoringTask[];
  nextMeeting?: Meeting;
  growth: GrowthSummary | null;
  feed: FeedItem[];
  unreadFeed: number;
  lastChange?: MentorHistoryEntry;
  onMessage: () => void;
  onRequest: () => void;
  onOpenTask: (id: string) => void;
  onSeeAllTasks: () => void;
  onSeeAllMeetings: () => void;
  onJoin: (m: Meeting) => void;
  onCalendar: (m: Meeting) => void;
  onReschedule: (m: Meeting) => void;
  onOpenHistory: () => void;
  onAck: (id: string) => void;
}): JSX.Element => {
  const [feedQuery, setFeedQuery] = useState('');
  const [feedKind, setFeedKind] = useState<'all' | FeedKind>('all');

  const stats = [
    { v: open.length, l: 'open to-dos', Ic: Icon.flag, tone: C.plum },
    {
      v: nextMeeting ? nextMeeting.when.split(' ')[0]! : '—',
      l: 'next meeting',
      Ic: Icon.calendar,
      tone: C.lilac,
    },
    { v: unreadFeed, l: 'new nudges', Ic: Icon.bell, tone: C.plum },
    { v: growth?.readinessLabel ?? '—', l: 'mentoring health', Ic: Icon.trend, tone: C.lilac },
  ];

  const feedKinds = Array.from(new Set(feed.map((f) => f.kind)));
  const filteredFeed = feed.filter((f) => {
    const matchesKind = feedKind === 'all' || f.kind === feedKind;
    const q = feedQuery.trim().toLowerCase();
    const matchesQuery = !q || f.text.toLowerCase().includes(q);
    return matchesKind && matchesQuery;
  });

  return (
    <View style={{ gap: 18 }}>
      <MentorCard mentor={mentor} onMessage={onMessage} onRequest={onRequest} />

      {lastChange ? (
        <Touchable
          accessibilityLabel="Mentor history"
          onPress={onOpenHistory}
          style={styles.historyBanner}
        >
          <View style={styles.historyIcon}>
            <Icon.history size={15} color={C.lilac.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.historyTitle}>
              Reassigned to {lastChange.to}
              {lastChange.when ? ` on ${lastChange.when}` : ''}
            </Text>
            <Text style={styles.historySub}>Tap to see why & your mentor history</Text>
          </View>
          <Icon.chevronRight size={15} color={C.lilac.solid} />
        </Touchable>
      ) : null}

      <View style={styles.statsRow}>
        {stats.map((s, i) => (
          <Card key={i} style={styles.statCard}>
            <s.Ic size={14} color={s.tone.solid} />
            {/* Word values ("Needs support") shrink to fit 2 lines instead of breaking mid-word. */}
            <Text
              style={styles.statValue}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {s.v}
            </Text>
            <Text style={styles.statLabel}>{s.l}</Text>
          </Card>
        ))}
      </View>

      {nextMeeting ? (
        <View>
          <SubHead label="Up next" action="All meetings" onAction={onSeeAllMeetings} />
          <MeetingCard
            meeting={nextMeeting}
            onJoin={onJoin}
            onCalendar={onCalendar}
            onReschedule={onReschedule}
          />
        </View>
      ) : null}

      {open.length > 0 ? (
        <View>
          <SubHead label="To-dos from your mentor" action="See all" onAction={onSeeAllTasks} />
          <View style={{ gap: 9 }}>
            {[...open]
              .sort((a, b) => (a.status === 'overdue' ? -1 : 0) - (b.status === 'overdue' ? -1 : 0))
              .slice(0, 3)
              .map((t) => (
                <TaskRow key={t.id} task={t} onOpen={onOpenTask} />
              ))}
          </View>
        </View>
      ) : null}

      <View>
        <SubHead label={`From Dr. ${mentor.last}`} />
        <TextInput
          value={feedQuery}
          onChangeText={setFeedQuery}
          placeholder="Search activity…"
          placeholderTextColor={T.mutedSoft}
          style={[inputStyle, { marginBottom: 9 }]}
        />
        {feedKinds.length > 1 ? (
          <View style={styles.chipsRow}>
            {(['all', ...feedKinds] as const).map((k) => {
              const on = feedKind === k;
              return (
                <Touchable
                  key={k}
                  accessibilityLabel={k}
                  onPress={() => setFeedKind(k)}
                  style={[
                    styles.termChip,
                    {
                      borderColor: on ? C.plum.solid : T.line,
                      backgroundColor: on ? C.plum.soft : T.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.termChipText,
                      {
                        color: on ? C.plum.ink : T.muted,
                        fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                      },
                    ]}
                  >
                    {k === 'all' ? 'All' : feedLabel(k)}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        ) : null}
        {filteredFeed.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {feed.length === 0
                ? 'No activity recorded yet.'
                : 'No activity matches your search or filter.'}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 9 }}>
            {filteredFeed.map((f) => {
              const meta = feedMeta(f.kind);
              const FI = Icon[meta.icon];
              const isNudge = f.kind === 'nudge';
              // 'assignment' is what the backend actually logs for a mentor
              // (re)assignment — 'mentor' is kept for older rows.
              const clickable = f.kind === 'assignment' || f.kind === 'mentor';
              return (
                <Card
                  key={f.id}
                  onPress={clickable ? onOpenHistory : undefined}
                  style={[
                    styles.feedCard,
                    { borderColor: isNudge && !f.ack ? `${meta.tone.solid}40` : T.line },
                  ]}
                >
                  <View style={styles.feedIcon}>
                    <FI size={15} color="#fff" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.feedText}>{f.text}</Text>
                    <Text style={styles.feedWhen}>{f.when}</Text>
                    {isNudge && !f.ack ? (
                      <View style={styles.feedActions}>
                        <Touchable
                          accessibilityLabel="Got it"
                          onPress={() => onAck(f.id)}
                          style={styles.feedAckBtn}
                        >
                          <Icon.check size={12} color="#fff" />
                          <Text style={styles.feedAckBtnText}>Got it</Text>
                        </Touchable>
                        <Touchable
                          accessibilityLabel="Reply"
                          onPress={onMessage}
                          style={styles.feedReplyBtn}
                        >
                          <Text style={styles.feedReplyBtnText}>Reply</Text>
                        </Touchable>
                      </View>
                    ) : null}
                    {isNudge && f.ack ? (
                      <View style={styles.feedAcked}>
                        <Icon.check size={12} color={ST.success} />
                        <Text style={styles.feedAckedText}>Acknowledged</Text>
                      </View>
                    ) : null}
                  </View>
                  {clickable ? <Icon.chevronRight size={15} color={T.mutedSoft} /> : null}
                </Card>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

// ── To-dos tab ──────────────────────────────────────────────────────
const TasksTab = ({
  open,
  doneTasks,
  doneFiltered,
  terms,
  taskTerm,
  setTaskTerm,
  onOpenTask,
}: {
  open: MentoringTask[];
  doneTasks: MentoringTask[];
  doneFiltered: MentoringTask[];
  terms: Term[];
  taskTerm: string;
  setTaskTerm: (id: string) => void;
  onOpenTask: (id: string) => void;
}): JSX.Element => (
  <View style={{ gap: 16 }}>
    <Text style={styles.introText}>
      To-dos your mentor assigned. Open one to post an update or submit it for review — your mentor
      sees it instantly.
    </Text>
    {open.length > 0 ? (
      <View>
        <SubHead label={`Open · ${open.length}`} />
        <View style={{ gap: 9 }}>
          {open.map((t) => (
            <TaskRow key={t.id} task={t} onOpen={onOpenTask} />
          ))}
        </View>
      </View>
    ) : null}
    <View>
      <SubHead label={`Completed · ${doneTasks.length}`} />
      {terms.length > 2 ? (
        <View style={styles.chipsRow}>
          {terms.map((tm) => {
            const on = taskTerm === tm.id;
            const n =
              tm.id === 'all' ? doneTasks.length : doneTasks.filter((t) => t.term === tm.id).length;
            return (
              <Touchable
                key={tm.id}
                accessibilityLabel={tm.label}
                onPress={() => setTaskTerm(tm.id)}
                style={[
                  styles.termChip,
                  {
                    borderColor: on ? C.plum.solid : T.line,
                    backgroundColor: on ? C.plum.soft : T.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.termChipText,
                    {
                      color: on ? C.plum.ink : T.muted,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {tm.label}
                </Text>
                {n > 0 ? (
                  <Text style={[styles.termChipCount, { color: on ? C.plum.solid : T.mutedSoft }]}>
                    {n}
                  </Text>
                ) : null}
              </Touchable>
            );
          })}
        </View>
      ) : null}
      {doneFiltered.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            Nothing completed{taskTerm !== 'all' ? ' this term' : ' yet'}.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 9 }}>
          {doneFiltered.map((t) => (
            <TaskRow key={t.id} task={t} onOpen={onOpenTask} />
          ))}
        </View>
      )}
    </View>
  </View>
);

// ── Meetings tab ────────────────────────────────────────────────────
const MeetingsTab = ({
  upcoming,
  pastAll,
  history,
  terms,
  term,
  setTerm,
  mtype,
  setMtype,
  onRequest,
  onJoin,
  onCalendar,
  onReschedule,
}: {
  upcoming: Meeting[];
  pastAll: Meeting[];
  history: Meeting[];
  terms: Term[];
  term: string;
  setTerm: (id: string) => void;
  mtype: MeetingModeFilter;
  setMtype: (m: MeetingModeFilter) => void;
  onRequest: () => void;
  onJoin: (m: Meeting) => void;
  onCalendar: (m: Meeting) => void;
  onReschedule: (m: Meeting) => void;
}): JSX.Element => (
  <View style={{ gap: 16 }}>
    <Touchable
      accessibilityLabel="Request a 1:1 with your mentor"
      onPress={onRequest}
      style={styles.requestBtn}
    >
      <Icon.plus size={14} color="#fff" />
      <Text style={styles.requestBtnText}>Request a 1:1 with your mentor</Text>
    </Touchable>

    <View>
      <SubHead label={`Upcoming · ${upcoming.length}`} />
      {upcoming.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>No meetings scheduled. Request one above.</Text>
        </Card>
      ) : (
        <View style={{ gap: 11 }}>
          {upcoming.map((m) => (
            <MeetingCard
              key={m.id}
              meeting={m}
              onJoin={onJoin}
              onCalendar={onCalendar}
              onReschedule={onReschedule}
            />
          ))}
        </View>
      )}
    </View>

    <View>
      <SubHead label={`History · ${pastAll.length}`} />
      {terms.length > 2 ? (
        <View style={styles.chipsRow}>
          {terms.map((tm) => {
            const on = term === tm.id;
            return (
              <Touchable
                key={tm.id}
                accessibilityLabel={tm.label}
                onPress={() => setTerm(tm.id)}
                style={[
                  styles.termChip,
                  {
                    borderColor: on ? C.plum.solid : T.line,
                    backgroundColor: on ? C.plum.soft : T.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.termChipText,
                    {
                      color: on ? C.plum.ink : T.muted,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {tm.label}
                </Text>
              </Touchable>
            );
          })}
        </View>
      ) : null}
      <View style={[styles.chipsRow, { marginBottom: 11 }]}>
        {HIST_TYPES.map((ht) => {
          const n =
            ht.id === 'all' ? pastAll.length : pastAll.filter((m) => m.mode === ht.id).length;
          const on = mtype === ht.id;
          return (
            <Touchable
              key={ht.id}
              accessibilityLabel={ht.label}
              onPress={() => setMtype(ht.id)}
              style={[
                styles.modeChip,
                {
                  borderColor: on ? C.plum.solid : T.line,
                  backgroundColor: on ? C.plum.soft : T.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  {
                    color: on ? C.plum.ink : T.muted,
                    fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                  },
                ]}
              >
                {ht.label}
              </Text>
              {n > 0 ? (
                <Text style={[styles.termChipCount, { color: on ? C.plum.solid : T.mutedSoft }]}>
                  {n}
                </Text>
              ) : null}
            </Touchable>
          );
        })}
      </View>
      {history.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            Nothing here{term !== 'all' || mtype !== 'all' ? ' for this filter' : ' yet'}.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 11 }}>
          {history.map((m) => (
            <MeetingCard key={m.id} meeting={m} />
          ))}
        </View>
      )}
    </View>
  </View>
);

// ── Growth tab ──────────────────────────────────────────────────────
const GrowthTab = ({ growth }: { growth: GrowthSummary | null }): JSX.Element => {
  if (!growth) {
    return (
      <View style={{ gap: 18 }}>
        <Text style={styles.introText}>
          A supportive read from your mentor — to guide your next steps, never to rank you.
        </Text>
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No growth insight generated yet. Check back after your mentor&apos;s next review.
          </Text>
        </Card>
      </View>
    );
  }

  // Matches web: a category with no headlines is omitted entirely, not shown
  // as its own empty card — only when EVERY category is empty does a single
  // generic empty state replace the whole grid.
  const sections = [
    {
      label: 'Your strengths',
      items: growth.strengths,
      tone: ST.success,
      soft: ST.successSoft,
      Ic: Icon.star,
    },
    {
      label: 'Areas to grow',
      items: growth.grow,
      tone: ST.warning,
      soft: ST.warningSoft,
      Ic: Icon.trend,
    },
    {
      label: 'Opportunities for you',
      items: growth.opportunities,
      tone: ST.info,
      soft: ST.infoSoft,
      Ic: Icon.sparkles,
    },
    {
      label: 'Challenges to watch',
      items: growth.challenges,
      tone: ST.danger,
      soft: ST.dangerSoft,
      Ic: Icon.shield,
    },
  ].filter((sec) => sec.items.length > 0);

  return (
    <View style={{ gap: 18 }}>
      <Text style={styles.introText}>
        A supportive read from your mentor — to guide your next steps, never to rank you.
      </Text>

      {growth.narrative || growth.readinessLabel ? (
        <Card style={styles.focusRow}>
          <View style={{ flex: 1, gap: 4 }}>
            {growth.readinessLabel ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Chip
                  bg={
                    growth.state === 'at_risk'
                      ? ST.dangerSoft
                      : growth.state === 'thriving'
                        ? ST.successSoft
                        : ST.infoSoft
                  }
                  color={
                    growth.state === 'at_risk'
                      ? ST.danger
                      : growth.state === 'thriving'
                        ? ST.success
                        : ST.info
                  }
                >
                  {growth.readinessLabel}
                </Chip>
                {growth.health != null ? (
                  <Text style={{ fontSize: 11, color: T.muted }}>{growth.health}/10</Text>
                ) : null}
                {growth.healthDelta != null ? (
                  <Text
                    style={{
                      fontSize: 11,
                      fontFamily: FONTS.sansBold,
                      color: growth.healthDelta >= 0 ? ST.success : ST.danger,
                    }}
                  >
                    {growth.healthDelta >= 0 ? `+${growth.healthDelta}` : growth.healthDelta}{' '}
                    recently
                  </Text>
                ) : null}
              </View>
            ) : null}
            {growth.narrative ? <Text style={styles.focusText}>{growth.narrative}</Text> : null}
          </View>
        </Card>
      ) : null}

      {sections.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No specific headlines yet — check back after your mentor&apos;s next review.
          </Text>
        </Card>
      ) : (
        sections.map((sec, i) => (
          <View key={i}>
            <SubHead label={sec.label} />
            <Card style={styles.listCard}>
              <View style={{ gap: 9 }}>
                {sec.items.map((x, j) => (
                  <View key={j} style={styles.listRow}>
                    <View style={[styles.listIcon, { backgroundColor: sec.soft }]}>
                      <sec.Ic size={12} color={sec.tone} />
                    </View>
                    <Text style={styles.listText}>{x}</Text>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        ))
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  counsellingLoading: { paddingVertical: 60, alignItems: 'center' },
  body: { padding: 16, paddingBottom: 26 },
  msgBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 14,
    height: 14,
    borderRadius: 8,
    backgroundColor: ST.danger,
    borderWidth: 1.5,
    borderColor: '#5A3066',
  },
  historyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: `${C.lilac.solid}33`,
    backgroundColor: C.lilac.soft,
  },
  historyIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: C.lilac.ink },
  historySub: { fontSize: 11, color: T.muted, marginTop: 1 },
  statsRow: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  statValue: { fontSize: 17, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 5 },
  statLabel: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  introText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  chipsRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap', marginBottom: 9 },
  termChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 13,
  },
  termChipText: { fontSize: 11.5 },
  termChipCount: { fontSize: 10, fontFamily: FONTS.mono },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  modeChipText: { fontSize: 11.5 },
  emptyCard: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  emptyText: { color: T.mutedSoft, fontSize: 12.5 },
  requestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 10,
    backgroundColor: C.plum.solid,
  },
  requestBtnText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  feedIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: C.plum.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedText: { fontSize: 12.5, color: T.ink, lineHeight: 18 },
  feedWhen: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  feedActions: { flexDirection: 'row', gap: 8, marginTop: 9 },
  feedAckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: C.plum.solid,
  },
  feedAckBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: '#fff' },
  feedReplyBtn: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedReplyBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  feedAcked: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  feedAckedText: { fontSize: 10.5, fontFamily: FONTS.sansSemibold, color: ST.success },
  focusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  focusText: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  listCard: { paddingVertical: 14, paddingHorizontal: 15 },
  listRow: { flexDirection: 'row', gap: 9 },
  listIcon: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listText: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 18, paddingTop: 2 },
});
