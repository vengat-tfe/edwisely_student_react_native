// Activity Wall data model — view-model the card renders, mapped 1:1 from the
// backend's getActivityWall `activity` object (see services/activityWallApi.ts).

import type { FeedbackSubject } from '@modules/feedbacks';

/**
 * Backend ACTIVITY-lifecycle phase (student-independent) — drives the status pill. This is the
 * `activity_phase` side of the split model (activity_phase / student_phase / button_phase).
 */
export type ActivityStatus = 'upcoming' | 'ongoing' | 'awaiting_results' | 'completed';

/** Server-computed student status pill (getActivityWall / getDashboardActivityWall). Drive the
 *  pill color/icon off THIS key, not off activity_phase/student_phase (which leak "view_results"
 *  to the whole roster). Null for Announcements (feature 26). */
export type StatusPillKey =
  | 'upcoming'
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'missed'
  | 'results_out';

/** Backend button_phase — the ONE actionable CTA, or null (no button). */
export type ButtonPhase =
  | 'start_test'
  | 'resume_test'
  | 'view_results'
  /** Completed + never attempted → a DISABLED "View Test" button (renders, no-op on tap). */
  | 'view_test_disabled'
  /** awaiting_results phase → render as PLAIN TEXT, not a button. */
  | 'awaiting_results';

export interface FacultyItem {
  /** `${feature_id}-${activity_id}` — unique list key (activity_id alone repeats across features). */
  id: string;
  /** Numeric activity_id — used for navigation + markSeenResults. */
  activityId: number;
  /** feature_id (1 Objective … 3 Subjective … 34 Case Studies) — drives icon/tone. */
  featureId: number;
  /** Live (feature 2/10) join code — enables joining THAT session directly. Null otherwise. */
  code: string | null;
  /** display_name, e.g. "Subjective" — shown as the type label. */
  type: string;
  /** faculty name (trimmed). */
  from: string;
  /** subject_name, e.g. "Web Design and Development". */
  course: string;
  /** college_subject_mapping_id — used for the course filter. */
  courseId: number;
  /** activity_name. */
  title: string;
  /** start_time, "YYYY-MM-DD HH:MM:SS" (local). */
  start: string | null;
  /** end_time, "YYYY-MM-DD HH:MM:SS" (local). */
  end: string | null;
  /** Case Study selection window start — non-null only for the 'student_choose' picker. */
  selectionStart: string | null;
  /** Case Study selection window end — non-null only for the 'student_choose' picker. */
  selectionEnd: string | null;
  /** time_limit ÷ 60, in minutes. */
  mins: number | null;
  questions: number | null;
  /** activity_phase — the activity's own lifecycle. Drives timing (the pill now uses statusPill). */
  status: ActivityStatus;
  /** student_status_pill — server-computed pill key. THE source of truth for the status pill. */
  statusPill: StatusPillKey | null;
  /** student_status_pill_display — render this verbatim as the pill text. */
  statusPillDisplay: string | null;
  /** activity_phase_label, e.g. "Completed" — the status-pill text (activity lifecycle). */
  phaseLabel: string;
  /** student_phase — the STUDENT's own progress (not_attempted / resume / submitted / view_results). */
  studentPhase: string | null;
  /** student_phase_label, e.g. "Not Attempted" — shown in the top pill when the student missed the
   *  assessment (window passed, no attempt), replacing the misleading activity-lifecycle label. */
  studentPhaseLabel: string;
  attempted: boolean;
  submitted: boolean;
  graded: boolean;
  /** Faculty reopened the assessment for the student — they can attempt again (so not "Unattempted"). */
  reopened: boolean;
  resultsReleased: boolean;
  /** seen_results — false → call markSeenResults on the next tap/open (API doc §7). */
  seenResults: boolean;
  /** Marks scored (only meaningful once results_released). */
  score: number | null;
  /** Score as a percentage (only meaningful once results_released). */
  scorePercentage: number | null;
  /** Total marks for the activity. */
  marks: number | null;
  /**
   * button_phase — backend-computed CTA (start_test / resume_test / view_results) or null when
   * there is no actionable button. Routing + "is this tappable?" both key off this.
   */
  buttonPhase: ButtonPhase | null;
  /**
   * The button's TEXT. For an actionable card = button_phase_label ("Start Test" / "Resume Test" /
   * "View Results"); otherwise the student's state label ("Submitted" / "Not Attempted") so the
   * muted button still reads sensibly.
   */
  action: string;
  /**
   * Announcement (feature 26) fields.
   * priority — backend sends 1 (high → the "IMPORTANT" badge) or 0 (normal). isRead — whether the
   * student has read it (for feature 26 this is derived from the wall's `seen_results` flag).
   * description — the announcement body (shown in the Read popup).
   */
  priority: number | string | null;
  isRead: boolean;
  description: string;
  /** Files attached to a notification — shown as tappable chips on the card. */
  attachments: WallAttachment[];
  /**
   * Case Study (feature 34) only: all_groups_allocated. While the activity is 'ongoing' but the
   * faculty is still forming groups (false), the card shows a "Groups are forming" chip instead of
   * the Start / add-to-planner actions.
   */
  allGroupsAllocated: boolean;
  /** Unit Feedback (feature 7) only: unit_id — opens that unit's native feedback list. */
  unitId: number | null;
  /** Subject Feedback (feature 8) only: subjects_list — the subjects/faculty to rate. */
  feedbackSubjects: FeedbackSubject[];
  /** True when this activity is already in My Planner (from getActivityWall `in_planner`) → ✓ not +. */
  inPlanner: boolean;
}

/** A notification attachment (feature 26). */
export interface WallAttachment {
  name: string;
  extension: string;
  url: string;
}

/** An item the student added to their plan, with a chosen target deadline. */
export interface PlanEntry {
  srcId: string;
  target: string;
}

export type WallTab = 'all' | 'todo' | 'done';

/** Push-notification deep link into the wall: find this card, scroll to it and tap it. */
export interface WallFocus {
  featureId: number;
  activityId: number;
}

export type ActivitywallStackParamList = {
  ActivitywallHome: { focus?: WallFocus } | undefined;
};
