// Domain types for the feedback module + its navigation param list. Server shapes
// mirror StudentmentoringBE's /college_feedback endpoints exactly (branch
// development_feedback — Student_Feedback_Module_API.md / STUDENT_FEEDBACK_HANDOFF.md),
// same as the student web app's feedback.types.ts.

export type QuestionType =
  | 'single'
  | 'multi'
  | 'likert'
  | 'rating'
  | 'scale'
  | 'yesno'
  | 'text'
  | 'short';

export type CampaignType = 'general' | 'unit' | 'amenities' | 'subject';
export type CampaignStatus = 'draft' | 'scheduled' | 'open' | 'closed';
export type ResponseStatus = 'submitted' | 'pending' | 'missed' | 'upcoming';
export type ResponseLockMode = 'locked_on_submit' | 'editable_until_close';

export interface FeedbackOption {
  option_id: string;
  option_text: string;
  position: number;
}

export interface FeedbackAnswer {
  value: number | null;
  option_ids: string[];
  text: string | null;
}

export interface FeedbackQuestion {
  feedback_question_id: string;
  question_id: string;
  position: number;
  version_id: number;
  question: string;
  type: QuestionType;
  min_scale: number | null;
  max_scale: number | null;
  is_required: 0 | 1;
  options: FeedbackOption[];
  answer: FeedbackAnswer;
}

export interface FeedbackSection {
  category_id: string | null;
  title: string | null;
  questions: FeedbackQuestion[];
}

// ── getMyFeedbacks ──
export interface FeedbackListItem {
  feedback_id: string;
  /** The Activity Wall card's activity_id (int surrogate) — null until the campaign has a card. */
  tracker_activity_id?: number | null;
  type: CampaignType;
  variant: string | null;
  title: string;
  description: string | null;
  term: string | null;
  status: CampaignStatus;
  start_time: string | null;
  doe: string | null;
  closed_at: string | null;
  is_anonymous: 0 | 1;
  response_lock_mode: ResponseLockMode;
  one_response_per_student: 0 | 1;
  question_count: number | null;
  subject_total: number | null;
  subject_done: number | null;
  submitted_at: string | null;
  response_status: ResponseStatus;
  is_locked: 0 | 1;
  /** For Subject this is a rollup — true when ANY owed subject has an active reopen. */
  is_reopened: 0 | 1;
  seen_status: 0 | 1;
  opened_count: number;
}

/** Aggregated server-side over the WHOLE filtered set, never just the returned page. */
export interface FeedbackStatusCounts {
  pending: number;
  upcoming: number;
  submitted: number;
  missed: number;
  closed: number;
  reopened: number;
}

export interface FeedbackListData {
  items: FeedbackListItem[];
  total: number;
  regular_pending_count: number;
  status_counts: FeedbackStatusCounts;
  page: number;
  limit: number;
  has_more: boolean;
}

// ── getMySubjectsToAnswer ──
export interface SubjectToAnswer {
  college_subject_mapping_id: number;
  subject_name: string;
  faculty_name: string | null;
  mapping_id: string | null;
  question_count: number;
  answered_count: number;
  submitted_at: string | null;
  response_status: ResponseStatus;
  is_locked: 0 | 1;
  is_reopened: 0 | 1;
}

export interface SemesterHubData {
  feedback_id: string;
  title: string;
  description: string | null;
  term: string | null;
  status: CampaignStatus;
  doe: string | null;
  is_anonymous: 0 | 1;
  response_lock_mode: ResponseLockMode;
  subject_total: number;
  subject_done: number;
  subjects: SubjectToAnswer[];
}

// ── getFeedbackToAnswer / getSubjectQuestionsToAnswer ──
export interface FeedbackFormData {
  feedback_id: string;
  type: CampaignType;
  variant: string | null;
  title: string;
  description: string | null;
  term: string | null;
  status: CampaignStatus;
  doe: string | null;
  is_anonymous: 0 | 1;
  one_response_per_student: 0 | 1;
  response_lock_mode: ResponseLockMode;
  college_subject_mapping_id?: number;
  subject_name?: string;
  faculty_name?: string | null;
  mapping_id?: string | null;
  submitted_at: string | null;
  response_status: ResponseStatus;
  is_locked: 0 | 1;
  is_editable: 0 | 1;
  /** True only while an active faculty reopen is what's making this editable. */
  is_reopened: 0 | 1;
  question_count: number;
  answered_count: number;
  sections: FeedbackSection[];
}

// ── save / submit ──
export interface FeedbackAnswerPayload {
  feedback_question_id: string;
  value?: number;
  option_ids?: string[];
  text?: string;
}

export interface SaveResult {
  answered_count: number;
  question_count: number;
  saved_at: string;
}

export interface SubmitResult {
  submitted_at: string;
  is_locked: 0 | 1;
  is_editable: 0 | 1;
}

export interface SubjectSubmitResult {
  college_subject_mapping_id: number;
  submitted_at: string;
  is_locked: 0 | 1;
  subject_done: number;
  subject_total: number;
  all_done: 0 | 1;
}

// ── local editing state ──
/** One question's in-progress edit, keyed by feedback_question_id. Mirrors FeedbackAnswer. */
export type AnswerDraft = FeedbackAnswer;
export type AnswerDraftStore = Record<string, AnswerDraft>;

export const emptyAnswer = (): AnswerDraft => ({ value: null, option_ids: [], text: null });

/** Status bucket shown on a card / used by the list filter tabs. */
export type CardStatus =
  | 'pending'
  | 'done'
  | 'submitted'
  | 'missed'
  | 'upcoming'
  | 'closed'
  | 'reopened';

/** Per-module navigation params. */
export type FeedbackStackParamList = {
  FeedbackList: undefined;
  /** Deep-link entry (activity wall): resolves the campaign type, then replaces itself with
   *  FeedbackSemHub (Subject campaign) or FeedbackResponse. */
  FeedbackLaunch: { feedbackId: string };
  FeedbackSemHub: { feedbackId: string };
  /** One screen renders the form, the read-only review and the submitted screen for a
   *  campaign (csmId set → one subject of a semester campaign). */
  FeedbackResponse: { feedbackId: string; csmId?: number };
};
