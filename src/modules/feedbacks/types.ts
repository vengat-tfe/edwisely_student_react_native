/**
 * Feedbacks — the three native feedback flows ported from the legacy iOS student app
 * (nativefeatures/ios/feedbacks/). These are the params the bridge's `open` takes.
 */

/** One entry of a legacy `semester_feedback` notification's `feedbacks` array. */
export interface SemesterFeedbackEntry {
  id: number;
  title: string;
  /** 1 once the student has submitted this one. */
  submitted: 0 | 1;
  description?: string | null;
  start_time?: string | null;
  doe?: string | null;
  type?: string | null;
  created_at?: string | null;
  modified_at?: string | null;
}

/**
 * One `subjects_list` entry of a Subject Feedback (feature 8) activity, as the activity
 * wall and the dashboard faculty feed both send it.
 */
export interface FeedbackSubject {
  /** The legacy semester feedback_id. */
  id: number;
  subjectName: string;
  taughtBy: string;
  submitted: boolean;
}

export type FeedbackOpenParams =
  /** Unit feedback — faculty star ratings for one unit (legacy `unit_feedback`). */
  | { type: 'unit'; unitId: number; subjectName: string }
  /** Subjective (semester) feedback questionnaire (legacy `semester_feedback`). */
  | { type: 'semester'; title: string; feedbacks: SemesterFeedbackEntry[] }
  /** General feedback — a classroom survey (legacy `Feedback`, wall feature 6). */
  | { type: 'general'; feedbackId: number };

export type FeedbackType = FeedbackOpenParams['type'];

/** What the native side needs before any flow can open. */
export interface FeedbacksSession {
  /** Legacy JWT from `/auth/getLegacyToken`. */
  accessToken: string;
  /** Legacy Python API root — `env.environment.legacyApiBaseUrl`. */
  legacyApiBaseUrl: string;
  /** Shows the points "Congrats" sheet after a Unit/Subjective submit. */
  pointsModuleEnabled: boolean;
  /** Brand hex for native alert tints. */
  primaryColor: string;
}
