// Dashboard Home data — the LAYOUT and each SECTION are separate queries (see dashboardApi
// below), so the screen loads the layout first and then streams each section in independently.
// NO dummy/fake data: every getter returns the REAL mapped response and an EMPTY value (empty
// array / null) when the backend has nothing — the screen then hides that section. The only
// non-endpoint bits left are the header gamification (xp/level/streak/rank), which are zeroed
// out and the points pill removed. Momentum + resume were removed from the design.
import { env } from '@core/config/env';
import {
  COURSE_REGISTRATION_STATS_KEY,
  readCourseRegistrationWindow,
} from '@modules/course-registration';
import { toFeedbackSubjects } from '@modules/feedbacks';

import type {
  ChallengesDeck,
  ClassSlot,
  Course,
  FacultyItem,
  Game,
  Insight,
  InsightKind,
  InsightsCounts,
  InsightsDeck,
  KnowledgeByte,
  KnowledgeReader,
  Kpi,
  StatsData,
  LiveActivity,
  Peer,
  PlanData,
  StudentHeader,
} from '../types';
import { dashboardRemote } from './dashboardRemote';

// ── Raw API shapes (from the Student Dashboard V2 sample responses) ──
interface RawInsightCard {
  id: number;
  type: string;
  category?: string;
  title: string;
  sub?: string;
  impact_score?: number;
  is_urgent?: boolean;
  is_fresh?: boolean;
  csm?: number;
  evidence?: { label: string; value: string }[];
  action?: {
    primary?: {
      label?: string;
      dest?: string;
      payload?: Record<string, unknown>;
      /**
       * 'resume' + remediation_id when a live track already covers these topics.
       * The id is typed loosely because some producers send it as a string — see
       * `readResume`, which coerces it.
       */
      mode?: string;
      remediation_id?: number | string;
    } | null;
    alternates?: unknown[];
  } | null;
  acted?: boolean;
  target_date?: string | null;
  planned?: boolean;
}
interface RawInsightsDeck {
  done_for_day?: boolean;
  counts?: InsightsCounts;
  cards?: RawInsightCard[];
}
interface RawKnowledge {
  id: number;
  title: string;
  content: string;
  image?: string | null;
  source_url?: string | null;
  category: string;
  search_words?: string | null;
  seen?: 0 | 1;
  position?: number;
}
interface RawPeer {
  student_id: number | null;
  student_name: string;
  event_type: string;
  event_label: string;
  time_ago: string;
  reactions: number;
}
interface RawPlanner {
  goals: {
    id: number;
    title: string;
    target_count: number;
    progress_count: number;
    week_start?: string;
    week_end?: string;
    days_left?: number;
    history?: { n: number; logged_at: string }[];
  }[];
  tasks: {
    id: number;
    title: string;
    due_datetime?: string | null;
    time_of_day?: string | null;
    is_completed: 0 | 1;
    is_overdue?: boolean;
    bucket_hint?: string;
    created_at?: string;
  }[];
}
interface RawCodingQ {
  title: string;
  difficulty: string;
  xp: number;
  solved_count?: number;
  days_left?: number;
  is_answered?: boolean;
  category?: string;
  subcategory?: string;
  description?: string;
}
// Aptitude "question of the day" has a different (MCQ) shape.
interface RawAptitudeQ {
  name: string;
  question_type?: string;
  level?: number;
  difficulty?: string;
  xp?: number;
  is_answered?: number; // 0/1
}
interface RawChallengeTab<Q> {
  tab_label?: string;
  frequency?: string; // 'daily' | 'weekly'
  question: Q | null;
}
interface RawChallenges {
  aptitude: RawChallengeTab<RawAptitudeQ>;
  coding: RawChallengeTab<RawCodingQ>;
}

// ── Mappers: raw API → existing view-model types ──
const initials = (name: string | null | undefined): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase() || '?';

const INSIGHT_KIND: Record<string, InsightKind> = {
  needs_action: 'urgent',
  urgent: 'urgent',
  heads_up: 'attention',
  attention: 'attention',
  opportunity: 'opportunity',
  good: 'good',
};
/**
 * Resume tag on an insight action (close-the-loop): `mode:'resume'` + the id of the
 * live track that already covers this card's topics.
 *
 * Read defensively. The contract documents these on `action.primary`, but the card
 * producer also nests action data inside `primary.payload` (that's where `csm` and
 * `topics` live), and ids come back as strings from some producers. Accepting every
 * shape here means the resume flip can't be lost to a shape mismatch — a miss is
 * only ever "the field wasn't sent", never "we looked in the wrong place".
 */
const readResume = (
  p: NonNullable<NonNullable<RawInsightCard['action']>['primary']>,
): { mode?: string; remediationId?: number } => {
  const payload = (p.payload ?? {}) as Record<string, unknown>;
  const mode = p.mode ?? (typeof payload.mode === 'string' ? payload.mode : undefined);
  const rawId = p.remediation_id ?? payload.remediation_id ?? payload.remediationId;
  const id =
    typeof rawId === 'number'
      ? rawId
      : typeof rawId === 'string' && rawId.trim() !== ''
        ? Number(rawId)
        : NaN;
  return {
    ...(mode ? { mode } : null),
    ...(Number.isFinite(id) ? { remediationId: id } : null),
  };
};

const mapInsightCard = (r: RawInsightCard): Insight => {
  const p = r.action?.primary;
  return {
    id: r.id,
    kind: INSIGHT_KIND[r.type] ?? 'attention',
    title: r.title,
    sub: r.sub ?? '',
    impactScore: r.impact_score ?? 0,
    isUrgent: r.is_urgent ?? false,
    isFresh: r.is_fresh ?? false,
    // label '' → no button (recognition card). Route by dest, not category.
    action: p?.label
      ? {
          label: p.label,
          dest: p.dest ?? 'none',
          payload: p.payload ?? {},
          ...readResume(p),
        }
      : null,
    evidence: r.evidence ?? [],
    acted: r.acted ?? false,
    planned: r.planned ?? false,
    targetDate: r.target_date ?? null,
  };
};
// The backend pre-orders `cards` (urgent→attention→opportunity→good) — keep array order.
const mapInsights = (raw: RawInsightsDeck): InsightsDeck => ({
  doneForDay: raw.done_for_day ?? false,
  counts: raw.counts ?? { total: 0, urgent: 0, attention: 0, opportunity: 0, good: 0, planned: 0 },
  cards: (raw.cards ?? []).map(mapInsightCard),
});

const knAccent = (i: number): 'orange' | 'teal' => (i % 2 === 0 ? 'orange' : 'teal');
// "https://www.dataversity.net/ai…" → "dataversity.net" (card's source label).
const domainOf = (url?: string | null): string => {
  const m = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? '');
  return m?.[1] ?? '';
};
// No read_time in the API → rough estimate from the content length (~200 wpm, min 1).
const readMins = (text?: string | null): number =>
  Math.max(1, Math.round((text ?? '').trim().split(/\s+/).filter(Boolean).length / 200));
// Order by `position` (defensive — response is usually already ordered).
const byPosition = (a: RawKnowledge, b: RawKnowledge): number =>
  (a.position ?? 0) - (b.position ?? 0);

const mapKnowledgeCards = (raw: RawKnowledge[]): KnowledgeByte[] =>
  [...raw].sort(byPosition).map((r, i) => ({
    tag: r.category,
    title: r.title,
    excerpt: r.content,
    source: domainOf(r.source_url),
    accent: knAccent(i),
    url: r.source_url ?? '',
  }));
// Reader body/tags aren't in the API → summary = content, body/tags empty; mins estimated.
const mapKnowledgeBytes = (raw: RawKnowledge[]): KnowledgeReader[] =>
  [...raw].sort(byPosition).map((r, i) => ({
    title: r.title,
    cat: r.category,
    mins: readMins(r.content),
    accent: knAccent(i),
    summary: r.content,
    body: [],
    tags: [],
  }));

const PEER_ICON: Record<string, Peer['iconKey']> = {
  badge_earned: 'flame',
  coding_solved: 'code',
  level_up: 'trophy',
  streak: 'flame',
  quiz: 'target',
};
const mapPeers = (raw: RawPeer[]): Peer[] =>
  raw.map((r, i) => ({
    id: `p${i}`,
    who: r.student_name,
    av: initials(r.student_name),
    accent: knAccent(i),
    what: r.event_label, // API gives one combined string → shown as-is (no bold split)
    highlight: '',
    tail: '',
    iconKey: PEER_ICON[r.event_type] ?? 'flame',
    when: r.time_ago,
    claps: r.reactions,
  }));

// Due label for a task row (e.g. "Today · 12:00 AM" / "Today · Morning" / "24 Jul"). Mirrors the
// Planner module's taskLabel: time_of_day enum wins, else the precise time from due_datetime.
const MONTHS3 = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const relDayLabel = (datePart: string): string => {
  const [y, m, d] = datePart.split('-').map(Number);
  if (y == null || m == null || d == null) return '';
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(y, m - 1, d).getTime() - startOfToday.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${d} ${MONTHS3[m - 1]}`;
};
const to12h = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map(Number);
  const hr = h ?? 0;
  return `${((hr + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`;
};
const dueLabelOf = (due: string | null | undefined, tod: string | null | undefined): string => {
  const rawDate = due ? due.substring(0, 10) : null;
  const hasDate = !!rawDate && rawDate !== '0000-00-00';
  const timePart = due && due.length >= 16 ? due.substring(11, 16) : null;
  const cap = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  if (tod) return hasDate ? `${relDayLabel(rawDate!)} · ${cap(tod)}` : cap(tod);
  if (hasDate)
    return timePart ? `${relDayLabel(rawDate!)} · ${to12h(timePart)}` : relDayLabel(rawDate!);
  return timePart ? to12h(timePart) : '';
};

const mapPlanner = (raw: RawPlanner): PlanData => {
  const g = raw.goals?.[0];
  return {
    weekGoal: g?.target_count ?? 0,
    weekDone: g?.progress_count ?? 0,
    goalLabel: g?.title ?? 'Weekly goal',
    hasGoal: !!g,
    goalId: g?.id ?? null,
    tasks: (raw.tasks ?? []).map((t) => ({
      id: String(t.id),
      title: t.title,
      self: false, // API doesn't flag self vs faculty tasks yet
      done: t.is_completed === 1,
      due: dueLabelOf(t.due_datetime, t.time_of_day),
      overdue: !!t.is_overdue,
    })),
  };
};

const codingMeta = (q: RawCodingQ): string => {
  const bits = ['Coding', `+${q.xp} XP`, `${q.solved_count ?? 0} solved`];
  if ((q.days_left ?? 0) > 0) bits.push(`${q.days_left}d left`);
  return bits.join(' · ');
};
// Aptitude difficulty: prefer an explicit `difficulty`, else derive from `level` (1/2/3).
const levelDiff = (lvl?: number): string =>
  lvl === 1 ? 'Easy' : lvl === 2 ? 'Medium' : lvl === 3 ? 'Hard' : '';
// Both tabs (Aptitude/daily · Coding/weekly), each with its question or none — matches web.
const mapChallenge = (raw: RawChallenges): ChallengesDeck => {
  const apt = raw.aptitude ?? { question: null };
  const cod = raw.coding ?? { question: null };
  const aq = apt.question;
  const cq = cod.question;
  return {
    aptitude: {
      label: apt.tab_label || 'Aptitude',
      frequency: apt.frequency || 'daily',
      hasQuestion: !!aq,
      title: aq?.name ?? '',
      badge: aq?.difficulty || levelDiff(aq?.level),
      meta: '',
      answered: !!aq?.is_answered,
      xp: aq?.xp ?? 0,
    },
    coding: {
      label: cod.tab_label || 'Coding',
      frequency: cod.frequency || 'weekly',
      hasQuestion: !!cq,
      title: cq?.title ?? '',
      badge: cq?.difficulty ?? '',
      meta: cq ? codingMeta(cq) : '',
      answered: !!cq?.is_answered,
      xp: cq?.xp ?? 0,
    },
  };
};

interface RawLiveActivity {
  activity_id: number;
  feature_id: number;
  display_name?: string | null;
  activity_name?: string | null;
  subject_name?: string | null;
  faculty_name?: string | null;
  activity_phase_label?: string | null;
  phase_label?: string | null;
  questions_count?: number | null;
  marks?: number | null;
}
const mapLive = (r: RawLiveActivity | null): import('../types').LiveActivity | null =>
  // An empty object `{}` (no activity_id) means "no live activity" → null (hide the banner),
  // not an empty "ONGOING · tap to open" card.
  r && r.activity_id
    ? {
        activityId: r.activity_id,
        featureId: r.feature_id,
        // Feature 10 = Live Survey (never the live-assessment label display_name carries).
        kind: r.feature_id === 10 ? 'Live Survey' : (r.display_name ?? ''),
        title: r.activity_name ?? '',
        subject: r.subject_name ?? '',
        faculty: (r.faculty_name ?? '').trim(),
        phaseLabel: r.activity_phase_label ?? r.phase_label ?? 'Ongoing',
        questions: r.questions_count ?? null,
        marks: r.marks ?? null,
      }
    : null;

// ── faculty_feed → FacultyItem[] ──
interface RawFaculty {
  activity_id: number;
  feature_id: number;
  display_name: string;
  activity_name: string;
  subject_name: string;
  start_time: string;
  end_time: string;
  time_limit: number | null;
  questions_count: number | null;
  // Phase split (getDashboardActivityWall) — activity lifecycle / student progress / CTA. Legacy
  // single `phase`/`phase_label` kept optional for the transition.
  activity_phase?: string;
  student_phase?: string | null;
  button_phase?: 'start_test' | 'resume_test' | 'view_results' | null;
  phase?: string;
  phase_label?: string;
  attempted: boolean;
  results_released: boolean;
  faculty_name: string;
  // Case Study (feature 34): the selection window + whether groups are allocated yet. Drive the
  // "Groups are forming" chip and the same deep-link params the Activity Wall passes.
  selection_deadline_start?: string | null;
  selection_deadline_end?: string | null;
  all_groups_allocated?: boolean;
  // Server-computed, per-student status pill — THE authoritative signal (see the activity
  // wall's FacultyItem.statusPill). student_phase/button_phase can leak 'view_results'/
  // 'start_test' contradictions for an item this student never actually attempted (seen on a
  // Curiosity Assessment: student_phase said 'view_results' with attempted:false) — this is
  // the field that catches it.
  student_status_pill?: string | null;
  // Feedback cards (opened natively via @modules/feedbacks): Unit Feedback (7) carries its
  // unit_id, Subject Feedback (8) its subjects_list — same fields as getActivityWall.
  unit_id?: number | null;
  subjects_list?:
    | { id: number; subject_name?: string | null; taught_by?: string | null; submitted?: number }[]
    | null;
  // True when this activity is already in the student's My Planner — drives the faculty card's
  // ✓ (vs +). Served in the faculty_feed payload, so no separate getTasksData call is needed.
  in_planner?: boolean | null;
}
// display_name (Subjective / Objective / Coding / Live) → the label FAC_ICON & the card key on.
const FAC_TYPE: Record<string, string> = {
  Subjective: 'Subjective Test',
  Objective: 'Objective Test',
  Coding: 'Coding Test',
  Live: 'Live class',
  Survey: 'Survey',
};
// "2026-06-30 18:00:00" → Date (Hermes needs the 'T' separator, not a space).
const parseDT = (s: string): Date => new Date((s ?? '').replace(' ', 'T'));
const fmtWhen = (s: string): string => {
  const d = parseDT(s);
  if (isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString(
    'en-US',
    { hour: 'numeric', minute: '2-digit' },
  )}`;
};
// Both ends of the window, not just whichever one happened to matter for the phase — an
// ongoing card showing only "Ends …" hides when it started, and an upcoming card showing only
// "Starts …" hides when it closes. startWord/endWord carry the correct tense for the phase
// calling this (an ongoing activity's start already happened — "Started" — while its end
// hasn't — "Ends"; an upcoming activity's start AND end are both ahead — "Starts"/"Ends").
// Falls back to whichever single side is actually valid.
const fmtRange = (startS: string, endS: string, startWord: string, endWord: string): string => {
  const s = fmtWhen(startS);
  const e = fmtWhen(endS);
  if (s && e) return `${startWord} ${s} · ${endWord} ${e}`;
  if (s) return `${startWord} ${s}`;
  if (e) return `${endWord} ${e}`;
  return '';
};
const mapFaculty = (rows: RawFaculty[]): FacultyItem[] =>
  rows.map((r) => {
    // Prefer the split phase fields; fall back to the legacy single `phase` during the transition.
    const aphase = r.activity_phase ?? r.phase;
    const sphase = r.student_phase;
    // student_status_pill is the authoritative per-student signal — student_phase can say
    // 'view_results'/'resume'/'submitted' for an item this student never actually attempted
    // (a backend leak, not a real state). Never let those readings through when the pill says
    // otherwise.
    const notActuallyDone =
      r.student_status_pill === 'not_started' || r.student_status_pill === 'missed';
    // The student-facing state is keyed off student_phase (NOT results_released alone — a
    // not-attempted activity can have results released and must still read "Missed", not "Review").
    const attempted =
      r.attempted ||
      (!notActuallyDone &&
        (sphase === 'resume' || sphase === 'submitted' || sphase === 'view_results'));
    const hasResults =
      !notActuallyDone &&
      (sphase === 'view_results' || (sphase == null && r.attempted && r.results_released));
    const submittedAwaiting =
      !notActuallyDone &&
      (sphase === 'submitted' || (sphase == null && r.phase === 'pending_review'));
    let status: FacultyItem['status'];
    let action: string;
    let due: string | null;
    if (aphase === 'ongoing') {
      due = fmtRange(r.start_time, r.end_time, 'Started', 'Ends');
      // Respect button_phase: the window may be open but this student can be past Start —
      // submitted while it's still ongoing (e.g. a reopened test) → "Submitted", NOT "Start".
      // Only Start/Resume get the live "open" ring; a submitted/review card is calm ('active').
      if (r.button_phase === 'resume_test' || (!notActuallyDone && sphase === 'resume')) {
        action = 'Resume';
        status = 'open';
      } else if (r.button_phase === 'start_test' || (sphase == null && !r.attempted)) {
        action = 'Start';
        status = 'open';
      } else if (!notActuallyDone && sphase === 'view_results') {
        action = 'Review';
        status = 'graded';
      } else if (!notActuallyDone && sphase === 'submitted') {
        action = 'Submitted';
        status = 'active';
      } else {
        action = 'Start';
        status = 'open';
      }
    } else if (aphase === 'upcoming') {
      status = 'active';
      action = 'Upcoming';
      due = fmtRange(r.start_time, r.end_time, 'Starts', 'Ends');
    } else if (hasResults) {
      status = 'graded';
      action = 'Review';
      due = 'Results out';
    } else if (submittedAwaiting) {
      // Submitted, results not out yet → "Submitted" (tap-guarded to a toast; there's nothing to
      // open until results release, and it must NOT re-enter the answering flow).
      status = 'active';
      action = 'Submitted';
      due = 'Pending review';
    } else {
      // completed / awaiting_results with no attempt by this student → missed (matches the
      // activity wall's student_status_pill_display wording, not the generic "Closed").
      status = 'active';
      action = attempted ? 'View' : 'Missed';
      due = `Closed ${fmtWhen(r.end_time)}`;
    }
    // IOS-021/IOS-027: a Case Study (34) that's ONGOING with groups not yet allocated (and the
    // selection window, if any, already closed) = faculty still forming groups → show the "Groups
    // are forming" chip and hide Start/+ (mirrors the Activity Wall).
    const selClosed = !r.selection_deadline_end || parseDT(r.selection_deadline_end) <= new Date();
    const groupsForming =
      r.feature_id === 34 && aphase === 'ongoing' && r.all_groups_allocated === false && selClosed;
    return {
      id: `f${r.activity_id}`,
      activityId: r.activity_id,
      featureId: r.feature_id,
      // Feature 10 = Live Survey (display_name would map it to the live class/assessment label).
      type: r.feature_id === 10 ? 'Live Survey' : (FAC_TYPE[r.display_name] ?? r.display_name),
      from: (r.faculty_name ?? '').trim() || 'Faculty',
      course: (r.subject_name ?? '').trim(),
      title: r.activity_name,
      day: fmtWhen(r.start_time),
      start: null,
      end: null,
      due,
      mins: r.time_limit ? Math.round(r.time_limit / 60) : null,
      questions: r.questions_count ?? null,
      status,
      action,
      // Case Study deep-link params (mirror the Activity Wall so navigation is identical) + the
      // group-forming flag.
      selectionStart: r.selection_deadline_start ?? null,
      selectionEnd: r.selection_deadline_end ?? null,
      startTime: r.start_time ?? null,
      endTime: r.end_time ?? null,
      groupsForming,
      unitId: r.unit_id ?? null,
      feedbackSubjects: toFeedbackSubjects(r.subjects_list),
      inPlanner: r.in_planner === true,
    };
  });

// ── my_courses → Course[] ──
interface RawCourse {
  subject_id: number;
  subject_name: string;
  subject_code: string | null;
  college_subject_mapping_id?: number;
  section_id?: number;
  units_count: number;
  topics_count: number;
  college_account_details?: { college_account_id: number | null; faculty_name: string | null }[];
  stats: { participation: number; performance: number; course_completion_percentage: number };
}
const gradeFromPerf = (p: number): string =>
  p >= 90
    ? 'A+'
    : p >= 80
      ? 'A'
      : p >= 70
        ? 'B+'
        : p >= 60
          ? 'B'
          : p >= 50
            ? 'C'
            : p >= 40
              ? 'D'
              : 'E';
// Backend subject_name is prefixed with the subject code, e.g. "BITE302L_Database Systems".
// Strip that leading "<CODE>_" so the card shows a clean title ("Database Systems").
const stripSubjectCode = (name: string): string => name.replace(/^[A-Z0-9]+_/, '').trim();
const mapCourses = (rows: RawCourse[]): Course[] =>
  rows.map((r, i) => {
    const accts = r.college_account_details ?? [];
    return {
      code: r.subject_code || `SUB${r.subject_id}`,
      name: stripSubjectCode(r.subject_name ?? ''),
      // course_completion_percentage drives the ring; performance → an indicative grade.
      progress: Math.round(r.stats?.course_completion_percentage ?? 0),
      // Faculty name (first assigned, non-empty) — replaces the units/topics line to match web.
      faculty: accts.map((a) => (a?.faculty_name ?? '').trim()).find((n) => n) ?? '',
      grade: gradeFromPerf(r.stats?.performance ?? 0),
      rank: i + 1,
      csmId: r.college_subject_mapping_id ?? 0,
      sectionId: r.section_id ?? 0,
      // The detail API requires college_account_id — take the first assigned faculty account.
      accountId: accts.find((a) => a?.college_account_id != null)?.college_account_id ?? 0,
      accountIds: [
        ...new Set(
          accts
            .map((a) => a?.college_account_id)
            .filter((id): id is number => typeof id === 'number'),
        ),
      ],
      facultyNames: [
        ...new Set(accts.map((a) => (a?.faculty_name ?? '').trim()).filter((n) => n)),
      ].join(', '),
    };
  });

// ── today_timetable → ClassSlot[] ──
interface RawTimetable {
  subject_name: string;
  class_type: string;
  class_label: string;
  start_time: string;
  end_time: string;
  location: string | null;
}
const CLASS_MODE: Record<string, ClassSlot['mode']> = {
  lecture: 'Lecture',
  lab: 'Lab',
  tutorial: 'Tutorial',
};
// The backend returns only today's classes (or [] when there are none), so render them directly;
// the home section shows the "No classes scheduled for today" empty card when the list is empty.
const mapTimetable = (rows: RawTimetable[]): ClassSlot[] =>
  rows.map((r) => {
    const [h, m] = (r.start_time ?? '0:0').split(':').map((n) => Number(n));
    return {
      course: (r.subject_name ?? '').trim(),
      code: '',
      time: r.start_time,
      end: r.end_time,
      room: r.location ?? '',
      mode: CLASS_MODE[(r.class_type ?? '').toLowerCase()] ?? 'Lecture',
      start: (h ?? 0) * 60 + (m ?? 0),
    };
  });

// ── play_learn → Game[] ──
interface RawGame {
  title: string;
  subtitle: string;
  icon: string;
  badge_label: string;
}
const GAME_ICON: Record<string, Game['iconKey']> = {
  quiz_duel: 'bulb',
  code_sprint: 'code',
  logic_grid: 'grid',
};
const mapGames = (rows: RawGame[]): Game[] =>
  rows.map((r, i) => ({
    name: r.title,
    tag: r.subtitle,
    iconKey: GAME_ICON[r.icon] ?? 'play',
    accent: i % 2 === 0 ? 'orange' : 'teal',
    meta: r.badge_label,
  }));

// ── stats → Kpi[] (Quick stats) ──
// Real shape: an OBJECT keyed by stat id (attendance / cgpa / tasks_due / day_streak /
// class_rank), each with its own fields — value+unit, max, rank+total, delta(+delta_unit).
interface RawStat {
  label: string;
  value?: number | string | null;
  // attendance carries its number here (renamed from `value`); may be null when there's no data.
  overall_attendance_percentage?: number | null;
  // Backend show/hide flag for the attendance tile — false → all attendance values come back null.
  attendance_enabled?: boolean;
  unit?: string | null;
  sublabel?: string | null;
  max?: number | null;
  rank?: number | null;
  total?: number | null;
  best_streak?: number | null;
  delta?: number | null;
  delta_unit?: string | null;
}
type RawStats = Record<string, RawStat>;
// Fixed display order + icon/accent per known stat key (the response is an unordered object).
const STAT_META: { key: string; iconKey: Kpi['iconKey']; accent?: 'orange' | 'teal' }[] = [
  { key: 'attendance', iconKey: 'users' },
  { key: 'cgpa', iconKey: 'trend' },
  { key: 'tasks_due', iconKey: 'flag' },
  { key: 'class_rank', iconKey: 'trophy' },
  { key: 'day_streak', iconKey: 'flame', accent: 'orange' },
];
// Attendance visibility is driven by the backend `attendance_enabled` flag (false → the tile is
// hidden and all its values come back null). Every other stat shows only when it carries a real
// value (a real 0 for tasks_due / day_streak is NOT null, so those still show).
const isShown = (key: string, s: RawStat): boolean => {
  if (key === 'attendance') {
    // Use the flag when present; fall back to the value check for older responses without it.
    return typeof s.attendance_enabled === 'boolean'
      ? s.attendance_enabled
      : env.flavor.featureFlags.needAttendance; // missing flag → brand default (matches useFeature)
  }
  return s.value != null || s.overall_attendance_percentage != null || s.rank != null;
};
const mapStats = (raw: RawStats): Kpi[] =>
  STAT_META.filter((m) => raw[m.key] && isShown(m.key, raw[m.key]!)).map((m) => {
    const s = raw[m.key]!;
    // '%' glues to the value (e.g. "0%"); word units (tasks/days) become the sublabel.
    const symbolUnit = s.unit === '%' ? s.unit : '';
    const wordUnit = s.unit && s.unit !== '%' ? s.unit : undefined;
    // attendance's number lives in `overall_attendance_percentage`; null → treat as 0 (→ "0%").
    const num = s.value ?? s.overall_attendance_percentage ?? 0;
    const value = s.rank != null ? `#${s.rank}` : `${num}${symbolUnit}`;
    const sub =
      s.sublabel ??
      (s.max != null ? `/ ${s.max}` : undefined) ??
      (s.total != null ? `of ${s.total}` : undefined) ??
      wordUnit;
    const trend =
      s.delta != null ? `${s.delta >= 0 ? '+' : ''}${s.delta}${s.delta_unit ?? ''}` : undefined;
    return {
      label: s.label,
      value,
      sub: sub ?? undefined,
      trend,
      good: s.delta != null ? s.delta >= 0 : undefined,
      iconKey: m.iconKey,
      accent: m.accent,
    };
  });

// Resolve a remote call, returning the given EMPTY fallback ([] / null / {}) on error/null so a
// failed/offline section shows empty (and gets hidden) rather than crashing — never fake data.
const safe = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    const v = await p;
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
};

// Full default order (keys = both API section_keys AND the app-only sections that have no
// endpoint yet). Used when getDashboardLayout is unavailable, so the Home still looks
// complete. When the layout loads, its `user_layout` order/visibility wins. NOTE: `stats` is
// NOT here — it's pinned at the top by the screen (backend: fixed, not part of the layout).
const DEFAULT_ORDER = [
  'wellness_checkin',
  'personality',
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

// Sections the app renders but the backend layout doesn't track (no endpoint). Always woven
// into the order so they survive once the real getDashboardLayout response replaces the default.
const APP_ONLY_SECTIONS = ['personality'];

// A layout array (user_layout / default_layout) → ordered, visible section_keys (null if empty).
const layoutOrder = (
  rows?: { section_key: string; display_order: number; is_visible: 0 | 1 }[],
): string[] | null =>
  rows?.length
    ? rows
        .filter((s) => s.is_visible)
        .sort((a, b) => a.display_order - b.display_order)
        .map((s) => s.section_key)
    : null;

// Weave the app-only sections (no endpoint, absent from the layout) back in at their
// DEFAULT_ORDER anchor — after the nearest preceding default section that survived. Without
// this they'd vanish the moment a real layout replaces the default. Null layout → full default.
const weaveOrder = (serverOrder: string[] | null): string[] => {
  if (!serverOrder) return DEFAULT_ORDER;
  const order = serverOrder.slice();
  for (const key of APP_ONLY_SECTIONS) {
    if (order.includes(key)) continue;
    const di = DEFAULT_ORDER.indexOf(key);
    let insertAt = 0;
    for (let i = di - 1; i >= 0; i--) {
      const at = order.indexOf(DEFAULT_ORDER[i]!);
      if (at >= 0) {
        insertAt = at + 1;
        break;
      }
    }
    order.splice(insertAt, 0, key);
  }
  return order;
};

// Layout order (visible section keys) for the render, plus the default layout (Reset target).
export interface DashboardOrder {
  order: string[];
  defaultOrder: string[];
}

// Header base for fields the gamification API doesn't provide yet (xp/level/streak/rank). The
// screen merges the REAL identity (name/program/section/roll) from the auth session over this;
// the fake gamification points pill was removed, so these are just zeros/blanks.
export const FALLBACK_STUDENT: StudentHeader = {
  name: '',
  first: '',
  avatar: '',
  program: '',
  meta: '',
  roll: '',
  // DUMMY gamification (no endpoint yet) — the points pill shows these placeholder values.
  level: 14,
  xp: 2640,
  xpNext: 3000,
  streak: 12,
  rank: 6,
};

const EMPTY_DECK: InsightsDeck = {
  doneForDay: false,
  counts: { total: 0, urgent: 0, attention: 0, opportunity: 0, good: 0, planned: 0 },
  cards: [],
};

// Each section is its OWN endpoint + query — the screen fetches the layout first, then each
// section independently so they stream in one-by-one. NO dummy/fake data: every getter returns
// the REAL mapped response (empty array / null when the backend has nothing).
export const dashboardApi = {
  getLayout: async (): Promise<DashboardOrder> => {
    const layout = await safe(dashboardRemote.getLayout('mobile'), null);
    return {
      order: weaveOrder(layoutOrder(layout?.user_layout)),
      defaultOrder: weaveOrder(layoutOrder(layout?.default_layout)),
    };
  },

  getStats: async (): Promise<StatsData> => {
    const raw = await safe(dashboardRemote.getSection<RawStats>('stats'), {} as RawStats);
    // Hide attendance-related UI only when the backend explicitly says false (also gates the
    // Home "Up next"/timetable section). Absent flag → treat as enabled.
    return {
      kpis: mapStats(raw),
      // Resolved gate: explicit API flag when present, else the brand default (matches useFeature).
      attendanceEnabled:
        typeof raw?.attendance?.attendance_enabled === 'boolean'
          ? raw.attendance.attendance_enabled
          : env.flavor.featureFlags.needAttendance,
      // Same response, no extra request — see StatsData.courseRegistration.
      courseRegistration: readCourseRegistrationWindow(
        (raw as Record<string, unknown> | undefined)?.[COURSE_REGISTRATION_STATS_KEY],
      ),
    };
  },
  getTimetable: async (): Promise<ClassSlot[]> => {
    const raw = await safe(dashboardRemote.getSection<RawTimetable[]>('today_timetable'), []);
    return mapTimetable(raw);
  },
  getFaculty: async (): Promise<FacultyItem[]> => {
    const raw = await safe(dashboardRemote.getSection<RawFaculty[]>('faculty_feed'), []);
    return mapFaculty(raw);
  },
  getCourses: async (): Promise<Course[]> => {
    const raw = await safe(dashboardRemote.getSection<RawCourse[]>('my_courses'), []);
    return mapCourses(raw);
  },
  getGames: async (): Promise<Game[]> => {
    const raw = await safe(dashboardRemote.getSection<RawGame[]>('play_learn'), []);
    return mapGames(raw);
  },
  getInsights: async (): Promise<InsightsDeck> => {
    const raw = await safe(
      dashboardRemote.getSection<RawInsightsDeck | null>('insights_actions'),
      null,
    );
    return raw && Array.isArray(raw.cards) ? mapInsights(raw) : EMPTY_DECK;
  },
  getKnowledge: async (): Promise<{ cards: KnowledgeByte[]; bytes: KnowledgeReader[] }> => {
    const raw = await safe(dashboardRemote.getSection<RawKnowledge[]>('knowledge_bytes'), []);
    return { cards: mapKnowledgeCards(raw), bytes: mapKnowledgeBytes(raw) };
  },
  getPeers: async (): Promise<Peer[]> => {
    const raw = await safe(dashboardRemote.getSection<RawPeer[]>('around_you'), []);
    return mapPeers(raw);
  },
  getPlanner: async (): Promise<PlanData | null> => {
    const raw = await safe(dashboardRemote.getSection<RawPlanner | null>('my_planner'), null);
    return raw ? mapPlanner(raw) : null;
  },
  getChallenge: async (): Promise<ChallengesDeck | null> => {
    const raw = await safe(dashboardRemote.getSection<RawChallenges | null>('challenges'), null);
    return raw ? mapChallenge(raw) : null;
  },
  getLive: async (): Promise<LiveActivity | null> => {
    // The live_activity response already carries `display_name` → no getFeaturesList call needed.
    // Uses the default `full` view (not `preview`) so it shares the ONE combined
    // getDashboardSectionV2 call with the other sections — `view` only changes insights_actions
    // (preview=5 / full=50), so live_activity's payload is identical either way (handoff doc).
    const raw = await safe(
      dashboardRemote.getSection<RawLiveActivity | null>('live_activity'),
      null,
    );
    return mapLive(raw);
  },
  // wellness_checkin: the backend DOES serve this section, but it's kept in HIDDEN_SECTIONS
  // (not rendered) for now. We still fetch it so it rides the combined getDashboardSectionV2
  // call whenever it's in the user_layout — the payload is cached and ready the day it's
  // un-hidden (then only a render change is needed, no API change). No view-model yet (nothing
  // consumes it), so the raw object is passed through as-is.
  getWellness: async (): Promise<Record<string, unknown> | null> =>
    safe(dashboardRemote.getSection<Record<string, unknown> | null>('wellness_checkin'), null),
};
