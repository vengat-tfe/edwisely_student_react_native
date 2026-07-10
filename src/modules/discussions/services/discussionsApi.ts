// 🔧 FAKE API — the Discussions backend is not built yet, so every function returns
// static prototype data (from Student_Mobile_Discussions.html) after a small delay so
// the Loading state still shows. Do NOT change the function NAMES or RETURN TYPES —
// when the backend lands, replace ONLY the bodies with real `api.get/post(...)` calls
// (import { api } from '@core/api') and this is the ONE file that changes. Keep all
// fake data HERE (never in screens/hooks) so that swap stays a one-file change.
import type {
  ChannelInfo,
  ChannelRequest,
  ChannelRequestInput,
  DiscussionChannel,
  ThreadData,
  ThreadPost,
} from '../types';

/** The demo student's identity (would come from the auth profile with a real backend). */
export const SELF_INITIALS = 'AM';

const CHANNELS: DiscussionChannel[] = [
  {
    id: 'ch-os',
    name: 'Operating Systems',
    kind: 'course',
    members: 58,
    faculty: 'Dr. Rao',
    unread: 3,
    last: 'Sneha asked about TLB misses',
    when: '8m',
    tone: 'orange',
    pinned: true,
  },
  {
    id: 'ch-dbms',
    name: 'Database Systems',
    kind: 'course',
    members: 64,
    faculty: 'Dr. Iyer',
    unread: 0,
    last: 'When to denormalize? thread',
    when: '1h',
    tone: 'teal',
  },
  {
    id: 'ch-dsa',
    name: 'Data Structures',
    kind: 'course',
    members: 60,
    faculty: 'Dr. Rao',
    unread: 0,
    last: 'Recursion in real systems',
    when: '3h',
    tone: 'teal',
  },
  {
    id: 'ch-place',
    name: 'Placement Prep 2026',
    kind: 'club',
    members: 142,
    faculty: null,
    unread: 12,
    last: 'Mock interview slots open',
    when: '20m',
    tone: 'orange',
  },
  {
    id: 'ch-coding',
    name: 'Competitive Coding Club',
    kind: 'club',
    members: 88,
    faculty: 'Dr. Nair',
    unread: 0,
    last: 'Weekly contest leaderboard',
    when: 'Yesterday',
    tone: 'teal',
  },
  {
    id: 'ch-robo',
    name: 'Robotics Workshop',
    kind: 'event',
    members: 36,
    faculty: null,
    unread: 0,
    last: 'Bring your kits on Saturday',
    when: '2d',
    tone: 'orange',
  },
];

// The fully-populated sample thread (the pinned Operating Systems channel).
const OS_THREAD: ThreadPost[] = [
  {
    id: 't2',
    who: 'Dr. Rao',
    av: 'DR',
    role: 'faculty',
    when: '32m ago',
    body: 'Reminder: tomorrow’s quiz covers Paging and Page Replacement. Revise FIFO, LRU and Optimal — and the anomaly cases.',
    reacts: { '👍': 14, '🔥': 6, '❤️': 2 },
    tone: 'teal',
    pinned: true,
    replyList: [
      {
        id: 't2r1',
        who: 'Priya S.',
        av: 'PS',
        role: 'student',
        when: '28m ago',
        body: 'Thanks! Will the numericals be on optimal too?',
      },
      {
        id: 't2r2',
        who: 'Dr. Rao',
        av: 'DR',
        role: 'faculty',
        when: '25m ago',
        body: 'Yes — expect one numerical on each algorithm.',
      },
    ],
  },
  {
    id: 't1',
    who: 'Sneha P.',
    av: 'SP',
    role: 'student',
    when: '8m ago',
    body: 'In page replacement, why does LRU need a timestamp per page? Can’t we just use a counter?',
    reacts: { '👍': 4, '👀': 2 },
    tone: 'orange',
    replyList: [
      {
        id: 't1r1',
        who: 'Karan M.',
        av: 'KM',
        role: 'student',
        when: '5m ago',
        body: 'A counter works too — the timestamp is just one way to track recency.',
      },
    ],
  },
  {
    id: 't3',
    who: 'Karan M.',
    av: 'KM',
    role: 'student',
    when: '1h ago',
    body: 'Sharing my notes comparing the three algorithms with worked examples — hope it helps before the quiz.',
    reacts: { '❤️': 12, '🎉': 6 },
    tone: 'teal',
    replyList: [],
  },
  {
    id: 't4',
    who: 'You',
    av: SELF_INITIALS,
    role: 'self',
    when: '2h ago',
    body: 'Does thrashing only happen when the degree of multiprogramming is too high, or can a single process thrash too?',
    reacts: { '👍': 2 },
    tone: 'orange',
    replyList: [],
  },
];

// A light starter thread for the other channels (a faculty/organiser welcome + one reply).
const starterThread = (c: DiscussionChannel): ThreadPost[] => [
  {
    id: `${c.id}-t1`,
    who: c.faculty ?? 'Organisers',
    av: c.faculty
      ? c.faculty
          .replace(/^Dr\.\s*/, '')
          .split(/\s+/)
          .map((w) => w[0] ?? '')
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'OR',
    role: 'faculty',
    when: '1h ago',
    body: `Welcome to ${c.name} — introduce yourself and drop your questions here.`,
    reacts: { '👍': 5 },
    tone: 'teal',
    pinned: true,
    replyList: [],
  },
  {
    id: `${c.id}-t2`,
    who: 'Diya R.',
    av: 'DR',
    role: 'student',
    when: '40m ago',
    body: 'Thanks! Looking forward to this.',
    reacts: {},
    tone: 'orange',
    replyList: [],
  },
];

// The people directory used by the "add members" suggestions in a request.
const PEOPLE_POOL: string[] = [
  'Sneha P.',
  'Karan M.',
  'Diya R.',
  'Rohan K.',
  'Priya S.',
  'Ananya I.',
  'Vikram N.',
  'Meera J.',
  'Aditya R.',
  'Nisha T.',
  'Farhan A.',
  'Pooja M.',
];

const FILES_BY_KIND: Record<DiscussionChannel['kind'], ChannelInfo['files']> = {
  course: [
    { name: 'Unit notes (annotated).pdf', kind: 'Notes', by: 'Dr. Rao', when: '2d' },
    { name: 'Worked examples.pdf', kind: 'Notes', by: 'Karan M.', when: '1h' },
    { name: 'Last year question paper.pdf', kind: 'Paper', by: 'Dr. Rao', when: '1w' },
  ],
  club: [
    { name: 'Mock interview slots.xlsx', kind: 'Sheet', by: 'Placement Cell', when: '20m' },
    { name: 'Contest schedule.pdf', kind: 'PDF', by: 'Dr. Nair', when: '3d' },
  ],
  event: [
    { name: 'Kit checklist.pdf', kind: 'PDF', by: 'Organisers', when: '2d' },
    { name: 'Venue map.png', kind: 'Image', by: 'Organisers', when: '2d' },
  ],
};

const REQUESTS: ChannelRequest[] = [
  {
    id: 'r1',
    name: 'AI/ML Study Circle',
    kind: 'club',
    reason: 'Weekly paper-reading and hands-on sessions for ML beyond the syllabus.',
    members: ['Diya R.', 'Karan M.', 'Sneha P.'],
    status: 'pending',
    when: '2 days ago',
  },
  {
    id: 'r2',
    name: 'Hackathon Hunters',
    kind: 'event',
    reason: 'Coordinate teams and travel for inter-college hackathons.',
    members: ['Rohan K.', 'Priya S.'],
    status: 'approved',
    when: 'Last week',
  },
];

// Derive the details-drawer info for a channel (prototype `channelInfo`).
const channelInfo = (c: DiscussionChannel): ChannelInfo => {
  const faculty: ChannelInfo['members'] = c.faculty
    ? [{ name: c.faculty, role: 'faculty' as const }]
    : [];
  const me: ChannelInfo['members'][number] = { name: 'You', role: 'self' };
  const nStu = Math.min(PEOPLE_POOL.length, Math.max(0, c.members - faculty.length - 1));
  const students = PEOPLE_POOL.slice(0, nStu).map((name) => ({ name, role: 'student' as const }));
  const members = [...faculty, me, ...students];
  const pinned = c.pinned ? [{ who: c.faculty ?? 'Admin', when: '32m ago', body: c.last }] : [];
  return {
    members,
    more: Math.max(0, c.members - members.length),
    files: FILES_BY_KIND[c.kind] ?? [],
    pinned,
  };
};

// Small artificial latency so the Loading state is visible (matches other fake modules).
const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), 400));

// Monotonic id source for locally-created requests (Math.random / Date.now are avoided
// elsewhere in the repo tooling; a counter is deterministic and enough here).
let requestSeq = 0;

export const discussionsApi = {
  /** All channels the student can see (grouped by kind in the UI). */
  listChannels: (): Promise<DiscussionChannel[]> => delay(CHANNELS),

  /** A single channel with its posts and drawer details. */
  getThread: (channelId: string): Promise<ThreadData> => {
    const channel = CHANNELS.find((c) => c.id === channelId) ?? CHANNELS[0]!;
    const posts = channel.id === 'ch-os' ? OS_THREAD : starterThread(channel);
    return delay({ channel, posts, info: channelInfo(channel) });
  },

  /** Classmate directory for the "add members" picker. */
  listPeople: (): Promise<string[]> => delay(PEOPLE_POOL),

  /** The student's own channel requests. */
  listRequests: (): Promise<ChannelRequest[]> => delay(REQUESTS),

  /** Submit a new-channel request for approval → the created (pending) request. */
  submitRequest: (input: ChannelRequestInput): Promise<ChannelRequest> => {
    requestSeq += 1;
    return delay({
      id: `r-new-${requestSeq}`,
      name: input.name,
      kind: input.kind,
      reason: input.reason,
      members: input.members,
      status: 'pending' as const,
      when: 'Just now',
    });
  },
};
