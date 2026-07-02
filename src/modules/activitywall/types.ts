// Activity Wall data model — view-model the card renders, mapped 1:1 from the
// backend's getActivityWall `activity` object (see services/activityWallApi.ts).

/** Backend activity phase — drives the status pill + the All/To-do/Graded tabs. */
export type ActivityStatus = 'upcoming' | 'ongoing' | 'completed' | 'pending_review' | 'graded';

export interface FacultyItem {
  /** String form of activity_id (FlatList key). */
  id: string;
  /** Numeric activity_id — used for navigation + markSeenResults. */
  activityId: number;
  /** feature_id (1 Objective … 3 Subjective … 34 Case Studies) — drives icon/tone. */
  featureId: number;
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
  status: ActivityStatus;
  /** phase_label, e.g. "Pending Review" — the status-pill text. */
  phaseLabel: string;
  attempted: boolean;
  submitted: boolean;
  graded: boolean;
  resultsReleased: boolean;
  /** CTA label resolved from phase + flags: Start / Resume / View Result / Submitted / Missed / Upcoming. */
  action: string;
}

/** An item the student added to their plan, with a chosen target deadline. */
export interface PlanEntry {
  srcId: string;
  target: string;
}

export type WallTab = 'all' | 'todo' | 'done';

export type ActivitywallStackParamList = {
  ActivitywallHome: undefined;
};
