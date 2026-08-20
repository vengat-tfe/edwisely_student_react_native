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

/** A prior take, as returned in getTest.questions[].recordings[]. A skipped question gets its
 *  own row with `status: 'skipped'` and null urls/zeroed duration rather than being omitted. */
export interface RawRecording {
  recording_id: number;
  video_url: string | null;
  thumbnail_url: string | null;
  duration: number;
  attempt_number: number;
  is_selected: number;
  time_spent: number;
  status?: 'skipped';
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
  recordings: RawRecording[];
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
// A newer sample response shows `score_percent` at the criteria level and `marks` on the
// overview, instead of `percent` / `final_marks` seen before — both kept optional so either
// shape reads correctly without knowing for certain if it's a real rename or an abbreviated
// example.
export interface RawResultCriteria {
  name: string;
  percent?: number;
  score_percent?: number;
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
  thumbnail_url?: string;
  summary: string;
  transcript: RawTranscriptLine[];
  feedback: { strengths: string[]; areas_of_improvement: string[] };
  /** e.g. "Part 1". */
  part?: string;
  topics?: string[];
  /** e.g. "Remember"/"Understand". */
  blooms_level?: string;
  /** e.g. "Easy"/"Medium"/"Hard". */
  difficulty_level?: string;
}

export interface RawAssessmentOverview {
  final_marks?: string; // "80/100" — see marks below
  /** A newer sample uses this name instead of final_marks. */
  marks?: string;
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
  /** e.g. "BACSE106". */
  subject_code?: string;
  /** e.g. "Edwisely-SectionA". */
  section_name?: string;
  assessment_overview: RawAssessmentOverview;
  questions: RawResultQuestion[];
}

/* ── getStudentVideoAiEval (enveloped, nested) ───────────────────────────── */
// data.status gates the panel; data.data is the AI blob. Its top-level keys are documented,
// but several are arrays/objects whose INNER shape was never specified (no item shape for
// key_insights/concept_map/per_frame/key_moments, no field list for content_vs_delivery/
// reading_behaviour/visual_summary) — those stay `unknown` rather than a guessed shape.
export interface VideoAiEvalBlob {
  overall_score?: number;
  content_score?: number;
  delivery_score?: number;
  topic_identified?: string;
  /** Item shape not specified. */
  key_insights?: unknown[];
  /** Assumed number[] (0..1) — matches the confidence-arc chart's existing shape. */
  confidence_arc?: number[];
  arc_narrative?: string;
  /** Item shape not specified. */
  concept_map?: unknown[];
  pacing_verdict?: string;
  visual_scores?: {
    eye_engagement?: number;
    body_language?: number;
    delivery_confidence?: number;
    energy_and_engagement?: number;
    presentation_professionalism?: number;
  };
  speech_quality?: {
    clarity_score?: number;
    filler_words?: unknown;
    /** Assumed string[] of terms — shape not confirmed. */
    technical_vocabulary_used?: unknown;
    notes?: string;
  };
  what_worked?: string[];
  what_to_improve?: string[];
  /** Field list not specified. */
  content_vs_delivery?: Record<string, unknown>;
  /** Field list not specified. */
  reading_behaviour?: Record<string, unknown>;
  /** Field list not specified. */
  visual_summary?: Record<string, unknown>;
  /** Item shape not specified. */
  per_frame?: unknown[];
  /** Item shape not specified. */
  key_moments?: unknown[];
}

export interface VideoAiEval {
  status: 'generated' | 'not_generated';
  data?: VideoAiEvalBlob;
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

/** GET /videoAssess/getFacialFeatures's confirmed real response (checked directly against a
 *  live call). 404 (thrown as an ApiError by this app's standard in-body-status handling,
 *  not a normal resolve) when nothing has been captured yet for this student/test. */
export interface FacialFeaturesResult {
  questionnaire_id: number;
  student_id: number;
  facial_features: number[] | null;
  features_count: number;
  stored_at: string | null;
}
