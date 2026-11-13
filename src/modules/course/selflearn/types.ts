// Self-learning (Personalized Learning) — API contract. Typed from MOBILE_HANDOFF_self_learning.md
// §16 and checked against real vapt responses (getPath / getContent / getResult).
//
// The backend owns every rule and decision (pass marks, tries, retest vs catch-up, stuck,
// course-end). The app only READS `path.flow` / `part.flow` and renders it — rules are per
// blueprint, so never hard-code them (read pass_pct / retest_floor / budget from the payload).
//
// Vocabulary: blueprint = the path, part = a MODULE (always say "Module" to students, never
// "Unit"), block = one step (content or assessment), attempt = one sitting of an assessment.

// ───── Shared ─────

export type SLBlockKind = 'content' | 'assessment';
export type SLContentType =
  | 'file'
  | 'academic_material'
  | 'subject_content'
  | 'concept_deck'
  | 'ppt_deck'
  | 'simulation'
  | 'video_link'
  | 'rich_text';
export type SLAssessmentType =
  | 'objective'
  | 'subjective'
  | 'coding'
  | 'curiosity'
  | 'video'
  | 'case_study';
export type SLRole =
  | 'learn'
  | 'practice'
  | 'assessment'
  | 'retest'
  | 'catchup'
  | 'reassessment'
  | 'stuck'
  | 'apply'
  | 'course_end'
  | 'course_end_review'
  | 'course_end_stuck';
export type SLPolicy = 'advance' | 'block';
export type SLCompleteOn = 'open' | 'min_time' | 'all_cards' | 'manual';
export type SLEvalStatus = 'pending' | 'partial' | 'done' | 'failed';

export interface SLWindow {
  start_at: string | null;
  end_at: string | null;
  not_started: boolean;
  closed: boolean;
}

export interface SLProctoring {
  enabled: boolean;
  fullscreen: boolean;
  fullscreen_exit_limit: number;
  tab_switch_limit: number;
  auto_submit: boolean;
  block_copy_paste: boolean;
  block_right_click: boolean;
  camera: boolean;
  face_checks?: { no_face: boolean; multi_face: boolean; diff_face: boolean };
  network_check: boolean;
}

export interface SLTopicRef {
  topic_id: number;
  name: string;
  pct?: number;
  code?: string | null;
}

// ───── Blocks ─────

export interface SLBlockAttemptRow {
  attempt_id: number;
  attempt_no: number;
  status: 'in_progress' | 'submitted';
  released: boolean;
  score_pct: number | null;
  passed: boolean | null;
  time_spent_sec: number;
}

export interface SLBlockProgress {
  completed: boolean;
  attempts_used: number;
  attempts_allowed: number | null;
  open_attempt_id: number | null;
  last_submitted_attempt_id: number | null;
  attempts: SLBlockAttemptRow[];
  score_pct: number | null;
  passed: boolean | null;
  pending_evaluation: boolean;
  evaluation_failed: boolean;
  awaiting_release: boolean;
  time_spent_sec: number;
  cards_viewed?: number;
  cards_total?: number;
  next_card_no?: number | null;
}

export interface SLBlockContentMeta {
  source_type: string;
  card_count: number;
  simulation_count: number;
  file_name: string | null;
  category: string | null;
  complete_on: SLCompleteOn;
}

export interface SLBlockAssessmentMeta {
  delivery_mode: 'fixed' | 'adaptive';
  time_limit_sec: number | null;
  total_marks: number | null;
  pass_pct: number | null;
  question_count: number | null;
  results_mode: 'instant' | 'after_evaluation' | 'manual';
  max_attempts: number | null;
  /** 0 = unlimited. Opening an open attempt past this submits it. */
  max_opens: number;
  proctoring: SLProctoring;
}

export interface SLCatchupPractice {
  round: number;
  topics: SLTopicRef[];
  question_count: number;
}

export interface SLBlock {
  id: number;
  block_type: SLContentType | SLAssessmentType;
  block_kind: SLBlockKind;
  /** Missing → content counts as `learn`, assessment as `assessment` (use roleOf). */
  role?: SLRole | null;
  title: string;
  instructions: string | null;
  is_optional: boolean;
  parent_block_id?: number | null;
  state: 'open' | 'locked' | 'completed';
  locked_reason: string[];
  window: SLWindow;
  progress: SLBlockProgress;
  content?: SLBlockContentMeta;
  assessment?: SLBlockAssessmentMeta;
  catchup_practice?: SLCatchupPractice | null;
}

// ───── Parts (modules) ─────

export type SLPartStatus =
  | 'locked'
  | 'cleared'
  | 'carried'
  | 'evaluating'
  | 'review_requested'
  | 'blocked'
  | 'stuck'
  | 'retest_due'
  | 'reassess_due'
  | 'catchup'
  | 'in_progress'
  | 'not_started';

export type SLDecision = 'cleared' | 'retest' | 'catchup' | 'stuck' | 'passed' | 'review';

export interface SLFlowAttempt {
  attempt_id: number;
  block_id: number;
  role: SLRole;
  pct: number;
  decision: SLDecision;
  submitted_at: string;
}

export type SLReviewStatus = 'requested' | 'granted' | 'moved_on' | 'declined' | null;

export interface SLPartFlow {
  status: SLPartStatus;
  evaluation: { block_id: number; failed: boolean } | null;
  pass_pct: number;
  retest_floor: number;
  best_pct: number | null;
  attempts_used: number;
  budget: number;
  attempts_left: number;
  attempts: SLFlowAttempt[];
  weak_topics: SLTopicRef[];
  shaky_topics: SLTopicRef[];
  current_block_id: number | null;
  can_move_on: boolean;
  can_request_review: boolean;
  can_try_once_more: boolean;
  bonus_used: boolean;
  suggestions_done: string[];
  review_status: SLReviewStatus;
  carried: boolean;
  retry_block_id?: number | null;
  catchup_topics?: SLTopicRef[] | null;
}

export interface SLPart {
  id: number;
  unit_no: number;
  title: string;
  description: string | null;
  unit_id: number | null;
  state: 'open' | 'locked' | 'completed' | 'carried';
  locked_reason: string[];
  progress: {
    done: number;
    total: number;
    time_spent_sec: number;
    content_time_sec: number;
    assessment_time_sec: number;
  };
  /** null for gate-based paths and for the course-end part. */
  flow: SLPartFlow | null;
  blocks: SLBlock[];
}

// ───── Path ─────

export interface SLRules {
  pass_pct: number;
  retest_floor: number;
  unit_budget: number;
  course_end_budget: number;
  review_below: number;
  policy: SLPolicy;
  facilitator: string | null;
}

export interface SLReviewItem {
  topic_id: number;
  name: string;
  unit_no: number;
  part_id: number;
  why: string;
  deck_block_id: number | null;
  done: boolean;
}

export type SLCourseEndStatus =
  | 'locked'
  | 'open'
  | 'retake'
  | 'review'
  | 'stuck'
  | 'review_requested'
  | 'passed';

export interface SLFlaggedTopic {
  topic_id: number;
  name: string;
  pct: number;
  part_id: number;
  unit_no: number;
  deck_block_id: number | null;
  done: boolean;
  reviewed?: boolean;
}

export interface SLCourseEnd {
  part_id: number;
  status: SLCourseEndStatus;
  best_pct: number | null;
  attempts_used: number;
  budget: number;
  flagged_topics: SLFlaggedTopic[];
  blocking_units: { part_id: number; unit_no: number; title: string; status: SLPartStatus }[];
  current_block_id?: number | null;
  next_block_id?: number | null;
  can_request_review?: boolean;
  review_status?: SLReviewStatus;
  attempts?: SLFlowAttempt[];
}

export interface SLPathFlow {
  rules: SLRules;
  units_total: number;
  units_cleared: number;
  units_carried: number;
  review_list: SLReviewItem[];
  course_end: SLCourseEnd | null;
}

export interface SLPath {
  blueprint: {
    id: number;
    title: string;
    description: string | null;
    start_at: string | null;
    end_at: string | null;
  };
  parts: SLPart[];
  next_block_id: number | null;
  next_part_id: number | null;
  summary: {
    parts_total: number;
    parts_completed: number;
    blocks_total: number;
    blocks_completed: number;
    time_spent_sec: number;
    content_time_sec: number;
    assessment_time_sec: number;
  };
  /** null → gate-based path (not supported on mobile; shown as "not available"). */
  flow: SLPathFlow | null;
}

// ───── Summary (course page) ─────

export type SLNextKind =
  | 'learn'
  | 'practice'
  | 'assess'
  | 'retest'
  | 'catchup'
  | 'reassess'
  | 'evaluating'
  | 'stuck'
  | 'carried'
  | 'final'
  | 'finalreview'
  | 'finalstuck'
  | 'complete';

export interface SLSummaryUnit {
  part_id: number;
  unit_no: number;
  title: string;
  state: string;
  status: SLPartStatus;
  best_pct: number | null;
  attempts_used: number;
  attempts_left: number;
}

export interface SLSummary {
  has_path: boolean;
  blueprint?: { id: number; title: string };
  is_flow?: boolean;
  rules?: SLRules;
  parts_total?: number;
  blocks_total?: number;
  blocks_completed?: number;
  time_spent_sec?: number;
  units?: SLSummaryUnit[];
  units_total?: number;
  units_cleared?: number;
  current_part_id?: number | null;
  next?: {
    kind: SLNextKind;
    part_id: number | null;
    block_id: number | null;
    block_title?: string;
  } | null;
  course_end?: { part_id: number; status: SLCourseEndStatus } | null;
  complete?: boolean;
  started?: boolean;
}

// ───── Content ─────

export interface SLCard {
  id: number;
  name: string;
  code: string | null;
  /** Presigned (1 h) URL of the card's HTML. */
  url: string;
  order: number;
  topic?: { id: number; type: string; code: string | null };
}

/** A deck's simulation — not a card: opened on its own, never paged or sent as `card_id`. */
export interface SLSimulation {
  id: number;
  title: string;
  /** Presigned (1 h) URL of the simulation page. */
  url: string;
  order?: number;
}

export interface SLContentPayload {
  block: { id: number; block_type: string; title: string; instructions: string | null };
  content: {
    source_type: string;
    meta?: { complete_on?: SLCompleteOn; min_view_sec?: number };
    deck?: {
      id: number;
      name: string;
      syllabus_name?: string | null;
      reading_minutes?: number | null;
    };
    cards?: SLCard[];
    simulations?: SLSimulation[];
    body?: string;
    file?: { name: string; url: string; category: string | null; read_minutes?: number | null };
  };
  complete_on: SLCompleteOn;
  viewed_card_ids: number[];
  last_card_id: number | null;
  card_time_sec: Record<string, number>;
  progress: SLBlockProgress;
}

// ───── Attempts ─────

export interface SLOption {
  id: number;
  text: string;
  image: string | null;
}

export interface SLQuestion {
  id: number;
  section_id?: number | null;
  kind: string; // 'mcq_single' | 'mcq_multi' | 'numeric'
  text: string;
  image: string | null;
  marks: number;
  negative_marks?: number;
  options?: SLOption[];
  topics?: { id: number; type?: string; name?: string; code?: string | null }[];
  hint?: { text: string | null; image: string | null } | string | null;
  // coding
  title?: string | null;
  languages?: string[] | null;
  starter_code?: Record<string, string> | null;
  testcases?: SLTestcase[] | null;
  constraints?: { general: string | null; input: string | null; output: string | null } | null;
  // subjective
  submission?: SLSubmissionRules | null;
  // video
  recording?: SLRecordingRules | null;
  instructions?: string | null;
}

export interface SLTestcase {
  id?: number;
  no: number;
  input: string | null;
  output?: string | null;
  is_sample: boolean;
}

export interface SLSubmissionRules {
  allow_text?: boolean;
  allow_files?: boolean;
  file_types?: string[];
  max_files?: number;
  max_mb?: number;
}

export interface SLRecordingRules {
  prep_sec?: number;
  min_sec?: number;
  max_sec?: number;
  takes?: number;
}

/** MCQ `{option_ids}` · numeric `{value}` · written `{text}` (HTML) · coding `{code, language}`. */
export interface SLResponse {
  option_ids?: number[];
  value?: string;
  text?: string;
  code?: string;
  language?: string;
  /** Curiosity: the question the student asked. */
  question_text?: string;
}

/** An uploaded file (subjective upload, video take, thumbnail). */
export interface SLFileView {
  file_id: number;
  kind: 'upload' | 'sheet' | 'video_take' | 'thumbnail';
  name: string;
  mime: string | null;
  size_bytes: number | null;
  duration_sec?: number | null;
  take_no?: number | null;
  is_selected?: boolean;
  url?: string | null;
  status?: string;
}

export interface SLUploadInit {
  file_id: number;
  upload_id: string;
  part_size: number;
  take_no?: number | null;
  parts: { part_number: number; url: string }[];
}

export interface SLAnswer {
  pl_question_id: number;
  seq_no: number;
  response: SLResponse | null;
  marked_for_review: boolean;
  time_spent_sec: number;
  files?: SLFileView[];
}

export interface SLAttemptInfo {
  id: number;
  block_id: number;
  attempt_no: number;
  status: 'in_progress' | 'submitted';
  started_at: string;
  deadline_at: string | null;
  remaining_sec: number | null;
  timer_pending: boolean;
  time_spent_sec: number;
  lease_token: string | null;
  eval_status: SLEvalStatus;
  opens: number;
}

export interface SLAttemptPayload {
  attempt: SLAttemptInfo;
  block: {
    id: number;
    block_type: string;
    title: string;
    instructions: string | null;
    delivery_mode: 'fixed' | 'adaptive';
    time_limit_sec: number | null;
    total_marks: number | null;
    question_count: number | null;
    show_answers?: string;
    max_opens: number;
    sections?: {
      id: number;
      name: string;
      instructions: string | null;
      answer_count: number | null;
    }[];
  };
  answers: SLAnswer[];
  questions: SLQuestion[];
  proctoring: SLProctoring;
  proctor_counts?: { tab_switch: number; fullscreen_exit: number };
  adaptive?: { served: number; total: number | null; current_question_id: number | null };
  default_questions?: { topic_id: number; questions: SLQuestion[] }[];
  curiosity?: SLCuriosityPayload;
  case_study?: SLCaseStudyPayload;
}

// ───── Coding ─────

export interface SLCodeRunCase {
  no: number;
  status: string;
  is_sample: boolean;
  input?: string | null;
  expected?: string | null;
  got?: string | null;
  detail?: string | null;
  time_s?: number | null;
  memory_kb?: number | null;
}

export interface SLCodeRunStatus {
  run_id: number;
  ticket_id: string;
  status: 'pending' | 'done' | string;
  mode: 'samples' | 'custom' | 'all';
  language: string;
  verdict: string | null;
  passed: number;
  total: number;
  stdout?: string | null;
  testcases: SLCodeRunCase[];
}

// ───── Curiosity ─────

export interface SLCuriosityQuestion {
  seq_no: number;
  question_text: string;
  score: number;
  relevance?: number | null;
  depth?: number | null;
  bloom_level?: number | null;
  bloom_label?: string | null;
  verdict?: string | null;
  topic_name?: string | null;
  off_topic?: boolean;
}

export interface SLCuriosityPayload {
  reading: { title: string; text: string };
  question_cap: number;
  remaining: number;
  asked: SLCuriosityQuestion[];
}

export interface SLCuriosityAskResult extends SLCuriosityQuestion {
  remaining: number;
  time_spent_sec?: number;
}

// ───── Case study ─────

export interface SLCaseTask {
  index: number;
  text: string;
  status: 'not_started' | 'in_progress' | 'covered';
}

export interface SLCaseTurn {
  seq_no?: number;
  role: 'student' | 'tutor' | string;
  text: string;
  sec?: number;
}

export interface SLCase {
  pl_question_id?: number;
  title: string;
  scenario?: string | null;
  context?: string | null;
  /** The server sends `content`; body / text are kept for older payloads. */
  sections?:
    | {
        title?: string;
        heading?: string;
        order?: number;
        content?: unknown;
        body?: string;
        text?: string;
      }[]
    | null;
  learning_objectives?: unknown;
  key_facts?: unknown;
}

export interface SLCaseStudyPayload {
  needs_selection: boolean;
  allocation?: string;
  options?: { pl_question_id: number; title: string; scenario?: string | null }[];
  case?: SLCase | null;
  tasks?: SLCaseTask[];
  turns?: SLCaseTurn[];
  turns_used?: number;
  turn_limit?: number;
  concluded?: boolean;
}

export interface SLCaseChatResult {
  reply: string;
  turns_used: number;
  turn_limit: number;
  concluded: boolean;
  tasks: SLCaseTask[];
}

export interface SLAdaptiveStep {
  done: boolean;
  question?: SLQuestion | null;
  served: number;
  total: number | null;
  message?: string;
  reason?: string; // 'cap' | 'exhausted'
}

export interface SLAdaptiveAnswerResult {
  recorded: boolean;
  is_correct?: boolean;
  answer_key?: { option_ids?: number[]; accepted_values?: string[] } | null;
  solution?: { text: string | null; image: string | null } | null;
  next?: SLAdaptiveStep | null;
}

export interface SLSubmitResult {
  status: 'submitted';
  eval_status: SLEvalStatus;
  results_available?: boolean;
}

export type SLProctorEventType =
  | 'tab_switch'
  | 'window_blur'
  | 'fullscreen_exit'
  | 'copy_paste'
  | 'right_click'
  | 'offline'
  | 'auto_submit';

export interface SLProctorEvent {
  type: SLProctorEventType;
  at: string;
  pl_question_id?: number;
  count?: number;
  meta?: Record<string, unknown>;
}

// ───── Results ─────

export interface SLResultItem {
  pl_question_id: number;
  seq_no: number;
  /** null for student-authored items (e.g. curiosity questions) and removed questions. */
  question: SLQuestion | null;
  response: SLResponse | null;
  is_correct: boolean | null;
  marks_awarded: number | null;
  max_marks: number;
  time_spent_sec: number;
  answer_key?: {
    option_ids?: number[];
    accepted_values?: string[];
    model_answer?: string;
    explanation?: string;
  } | null;
  solution?: { text: string | null; image: string | null } | null;
  meta?: {
    topic_name?: string | null;
    blooms_label?: string | null;
    blooms_level?: number | null;
    difficulty_level?: number | string | null;
    section_title?: string | null;
  } | null;
  files?: SLFileView[];
  feedback?: {
    verdict?: string | null;
    summary?: string | null;
    strengths?: string[] | null;
    improvements?: string[] | null;
    flag?: string | null;
    flag_reason?: string | null;
    nudge?: string | null;
    stronger_rewrite?: string | null;
    transcript?: string | null;
  } | null;
  rubric_scores?:
    | { name?: string; criterion?: string; score?: number; max?: number; evidence?: string }[]
    | Record<string, unknown>
    | null;
  coding?: {
    language: string;
    verdict: string | null;
    passed: number;
    total: number;
    testcases?: SLCodeRunCase[];
    submissions?: {
      at: string;
      mode: string;
      verdict: string | null;
      passed: number;
      total: number;
    }[];
  } | null;
  curiosity?: SLCuriosityQuestion | null;
}

export interface SLResultTopic {
  id: number;
  type?: string;
  name?: string | null;
  code?: string | null;
  score?: number | null;
  max?: number | null;
  pct?: number | null;
}

export interface SLResult {
  attempt_id: number;
  block_id: number;
  title: string;
  block_type: string;
  attempt_no: number;
  submitted_at: string;
  submit_type: 'manual' | 'proctor' | 'timeout' | 'system';
  eval_status: SLEvalStatus;
  time_spent_sec: number;
  timing?: {
    total_sec: number;
    time_limit_sec: number | null;
    questions: number;
    answered: number;
    avg_per_question_sec: number;
  };
  released: boolean;
  message?: string;
  score?: number;
  max_score?: number;
  score_pct?: number;
  passed?: boolean;
  pass_pct?: number;
  answers_revealed?: boolean;
  items?: SLResultItem[];
  summary?: {
    total: number;
    correct: number;
    wrong: number;
    partial: number;
    skipped: number;
    accuracy_pct?: number | null;
  } | null;
  /** Per-topic marks, computed by the server (§13) — the "How you did by topic" rows. */
  topics?: SLResultTopic[] | null;
  /** The student's weakest topics in this attempt ("Topics to revise"). */
  next_steps?:
    | {
        topic_id: number;
        name?: string | null;
        pct?: number | null;
        deck_block_id?: number | null;
      }[]
    | null;
  /** The previous try of this module ("Since your last attempt"). */
  previous?: {
    attempt_id: number;
    score_pct?: number | null;
    submitted_at?: string | null;
    topics?: { topic_id: number; name?: string | null; pct?: number | null }[] | null;
  } | null;
  sections?:
    | {
        id: number;
        title: string;
        score?: number;
        max?: number;
        correct?: number;
        wrong?: number;
        skipped?: number;
        total?: number;
        time_sec?: number;
      }[]
    | null;
  adaptive?: {
    difficulty_breakdown?:
      | { level?: number; label?: string; attempted?: number; correct?: number }[]
      | null;
  } | null;
  curiosity?: {
    reading?: { title: string };
    asked?: number;
    cap?: number;
    avg?: { relevance?: number; depth?: number; bloom?: number; score?: number };
    best_seq_no?: number | null;
    coach_takeaway?: string | null;
    topics?:
      | {
          topic_code?: string | null;
          topic_name?: string | null;
          asked?: number | null;
          avg_score?: number | null;
        }[]
      | null;
    unexplored_topics?: { topic_code?: string | null; topic_name?: string | null }[] | null;
  } | null;
  case_study?: {
    case?: { title: string; scenario?: string | null };
    tasks?: SLCaseTask[];
    turns?: SLCaseTurn[];
    criteria?: {
      name: string;
      score: number;
      scale?: number;
      evidence?: string | null;
      level?: string;
    }[];
  } | null;
  subjective?: {
    strengths?: string[];
    improvements?: string[];
    flagged?: number | boolean;
  } | null;
  /** Proctoring tallies + log for this attempt (§13). */
  proctor?: {
    counts?: { tab_switch?: number; fullscreen_exit?: number };
    events?: { type: string; at: string; detail?: string | null }[];
  } | null;
}
