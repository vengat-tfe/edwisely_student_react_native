// Wire shapes for Live Survey — the student REST endpoints (`/live_survey/*`) and
// the Firestore session tree `live_surveys/{survey_id}_{code}`.

/** Every endpoint answers HTTP 200; the real outcome is `status` in the body. */
export interface Envelope<T> {
  status: number;
  message?: string;
  data?: T;
}

export type RevealResults = 'on-submit' | 'on-end' | 'never';
export type AudienceMode = 'roster' | 'hybrid' | 'open';

export interface ValidateCodeData {
  survey_id: number;
  code: number;
  name: string;
  faculty_name: string;
  audience_mode: AudienceMode;
  anonymous: boolean;
  reveal_results: RevealResults;
  student_name: string;
  student_rollnumber: string;
}

export interface SubmitAnswerBody {
  survey_id: number;
  question_id: number;
  option_id?: number;
  answer_text?: string;
  timetaken: number;
}

/* ── Firestore ── */

export interface SurveyMetaDoc {
  /** 1-based; -1 = lobby */
  current_question?: number;
  status?: 'active' | 'completed';
  reveal_results?: RevealResults;
  anonymous?: boolean;
  pacing?: { mode?: string; defaultSeconds?: number };
  name?: string;
  /** What the survey is for, as the faculty wrote it. */
  description?: string;
  /** shared instant the between-questions pause ends (Firestore Timestamp), when the faculty sets one */
  reveal_ends_at?: unknown;
}

export interface SurveyStudentDoc {
  id: string;
  name: string;
  roll_number: string;
  status: string;
  joined_at?: unknown;
  client_clock_ping?: unknown;
}

export interface SurveyQuestionDoc {
  id?: number;
  kind?: string;
  name?: string;
  order?: number;
  ques_published_time?: unknown;
  timelimit?: number;
  default_timelimit?: number;
  is_paused?: boolean;
  paused_at?: unknown;
  /**
   * The faculty app seeds an option's picture as `option_img` — the same spelling the
   * REST payload uses. This end was reading `option_image`, so every image option
   * arrived blank. Both are accepted now rather than betting on one.
   */
  options?: { id?: number; name?: string; option_img?: string; option_image?: string }[];
  /** Standalone question image. Neither app writes one today; accepted under both
   *  spellings so it works the moment one of them starts. */
  question_img?: string;
  question_image?: string;
  config?: { labelMin?: string; labelMax?: string; maxWords?: number; placeholder?: string };
}

export interface SurveyAnswerDoc {
  /** Which collection the row came from. Student and faculty ids are separate number
   *  spaces, so an id alone cannot say whose answer this is. */
  side?: 'student' | 'faculty';
  id: string;
  answered_at?: unknown;
  option_id: number | null;
  answer_text: string | null;
  time_spent: number;
}

/* ── getLiveSurveyResult (the student's results once the session has ended) ── */

export interface SurveyResultQuestion {
  id: number;
  kind: string;
  /** HTML for MCQ kinds, plain text otherwise */
  prompt: string;
  /** MCQ kinds only; `is_answer` is authoring metadata, never a "correct answer" */
  options: { id: number; name: string; is_answer?: boolean; response_count: number }[];
  /** distinct students who answered (not answer rows) */
  total_answered: number;
  /** every distinct text answer with its frequency; scale kinds carry the position */
  text_responses: { text: string; count: number }[];
  /** both null when this student skipped the question */
  my_answer: { option_id: number | null; answer_text: string | null };
}

export interface SurveyResultData {
  survey_id: number;
  name: string;
  questions_answered: number;
  questions: SurveyResultQuestion[];
  /** The room's own settings, echoed back with the results. The results screen is also reachable
   *  from the activity list, which carries no navigation params, so these are what it reads — the
   *  params are only a head start while the response is still in flight. */
  anonymous?: boolean;
  reveal_results?: RevealResults;
}
