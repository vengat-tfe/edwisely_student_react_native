// Raw Video Assessment v2 API response shapes (the server contract), BEFORE mapping to the
// prototype view-model in types.ts. Source: "Video Assessment v2 — Student FE Handoff".
// Base URL: https://hlqs52vekd.execute-api.ap-south-1.amazonaws.com/<stage>.
//
// Envelope note: most routes return { status, message, data }, but `getTest` returns its
// fields FLAT at the top level (status + name + questions + …, no `data` wrapper), and the
// two multipart routes return { is_valid, message }.

/** Standard response envelope: `{ status, message, data }`. `getTest` does NOT use it. */
export interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/* ── getTest (FLAT response) ─────────────────────────────────────────────── */
export interface RawTestQuestion {
  id: number;
  name: string;
  instructions: string;
  marks: number;
  order: number;
  prep_time: number;
  min_duration: number;
  max_duration: number;
  attempts_used: number;
  attempts_remaining: number;
  recordings: unknown[];
}

export interface RawRestrictiveConfig {
  enabled: boolean;
  tab_switch_limit: number;
  multi_face_limit: number;
  diff_face_limit: number;
  current_violations: {
    tab_switches: number;
    multi_face: number;
    diff_face: number;
    force_submitted: boolean;
  };
}

export interface RawProctoring {
  mode: string;
  camera_required: number;
  force_fullscreen: number;
  disable_copy_paste: number;
  lock_tab: number;
  tab_switch_threshold: number;
  multi_face_limit: number;
  diff_face_limit: number;
}

export interface RawProctoringEvent {
  id: number;
  event_code: string;
  severity: string;
  description: string;
}

export interface GetTestResponse {
  status: number;
  name: string;
  description: string;
  timelimit: number; // minutes
  collect_feedback: number;
  max_attempts_per_question: number;
  prep_time_duration: number;
  subject_name: string;
  questions: RawTestQuestion[];
  start_time: string;
  date_of_expiry: string;
  remaining_test_duration: number;
  restrictive_config: RawRestrictiveConfig;
  mode: string;
  proctoring: RawProctoring;
  proctoring_events: RawProctoringEvent[];
  registered_features: string;
  resume_test: number;
}

/* ── getStudentAssessmentResults (enveloped: data) ───────────────────────── */
export interface RawResultCriteria {
  name: string;
  percent: number;
}

export interface RawTranscriptLine {
  timestamp: string;
  seconds: number;
  text: string;
}

export interface RawResultQuestion {
  id: number;
  text: string;
  grade: string; // "17/20"
  score_percent: number;
  band: string;
  criteria: RawResultCriteria[];
  video_url: string;
  summary: string;
  transcript: RawTranscriptLine[];
  feedback: { strengths: string[]; areas_of_improvement: string[] };
}

export interface RawAssessmentOverview {
  final_marks: string; // "80/100"
  band: string;
  score_percent: number;
  released: string;
  question_count: number;
  rank: number | null;
  time_spent: string;
  unattempted: number;
}

export interface StudentAssessmentResults {
  test_name: string;
  subject_name: string;
  assessment_overview: RawAssessmentOverview;
  questions: RawResultQuestion[];
}

/* ── getStudentVideoAiEval (enveloped, nested) ───────────────────────────── */
// data.status gates the panel; data.data is the (undocumented) AI blob — delivery radar,
// confidence arc, key insights, concept pacing, vocabulary. Typed loosely until the blob
// shape is documented.
export interface VideoAiEval {
  status: 'generated' | 'not_generated';
  data?: Record<string, unknown>;
}

/* ── write endpoints (Phase 2 — record/upload/proctor/submit) ────────────── */
export interface InitiateUploadResult {
  upload_id: string;
  video_s3_key: string;
  thumbnail_s3_key: string;
  parts: { part_number: number; upload_url: string }[];
}

export interface QuestionSubmissionResult {
  recordings: {
    recording_id: string;
    video_url: string;
    duration: number;
    is_selected: number;
  }[];
  attempts_used: number;
  attempts_remaining: number;
  max_attempts_reached: boolean;
}

export interface TestSubmissionResult {
  submission_id: string;
  submitted_questions_count: number;
  total_questions_count: number;
}

/** A React Native file part for multipart uploads (`{ uri, type, name }`). */
export interface FileRef {
  uri: string;
  type: string;
  name: string;
}

/** Multipart routes return `{ is_valid, message }` (NOT the standard envelope). */
export interface MultipartResult {
  is_valid: boolean;
  message: string;
}
